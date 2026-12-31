import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { useAtom } from "jotai";
import type { Picture } from "../../engine/game";
import { isPartyFinished } from "../../engine/board/progress";
import {
  builtins,
  loadLibrary,
  upgradeMosaicThumbnails,
  importImage,
  importSharedImages,
  openImage,
  openParty,
  deleteImage,
  deleteParty,
  type Party,
  type GalleryImage,
} from "../../library/storage/library";
import { shuffled } from "../../shared/shuffle";
import type { CollectionId } from "../../library/images/collections";
import type { LibraryTab } from "../../ui/library/library-navigation";
import type { DeleteTarget } from "../../ui/dialogs/game-dialogs";
import { takeUpdateParty } from "../pwa/update";
import { readRoute } from "../navigation/navigation-history";
import { settings } from "../settings/settings";
import type { Session } from "../session/use-game-session";

export function useLibrary({
  play,
  lastSave,
  warn,
}: {
  play: Dispatch<SetStateAction<Session | undefined>>;
  lastSave: RefObject<Promise<boolean>>;
  warn: (message: string) => void;
}) {
  const [surpriseImport, setSurpriseImport] = useAtom(settings.surpriseImport);
  const [picture, choose] = useState<{ image: Picture; item: GalleryImage }>();
  const [images, setImages] = useState<GalleryImage[]>(builtins);
  const [parties, setParties] = useState<Party[]>([]);
  const [tab, setTab] = useState<LibraryTab>("gallery");
  const [collection, setCollection] = useState<CollectionId>();
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [busy, wait] = useState(true);
  const [ready, setReady] = useState(false);
  const screenLoad = useRef<symbol | undefined>(undefined);
  useEffect(() => {
    loadLibrary()
      .then(async ({ images, parties }) => {
        setImages(images);
        setParties(parties);
        const url = new URL(location.href);
        const shared = url.searchParams.get("shared");
        const updateParty = takeUpdateParty();
        if (shared || url.searchParams.has("share-error")) {
          setTab("gallery");
          setCollection("custom");
          try {
            if (!shared) throw new Error("Share failed");
            const imported = await importSharedImages(shared, surpriseImport);
            setImages((items) => [
              ...items.filter(
                (item) =>
                  !imported.images.some((image) => image.id === item.id),
              ),
              ...imported.images,
            ]);
            if (imported.failed)
              warn(`Не удалось добавить изображений: ${imported.failed}.`);
          } catch {
            warn("Не удалось получить изображения из меню «Поделиться».");
          }
          url.searchParams.delete("shared");
          url.searchParams.delete("share-error");
          history.replaceState(history.state, "", url);
        } else {
          const party = parties.find((p) => p.id === updateParty);
          if (party) {
            try {
              const session = await loadSession(party, images);
              const source = readRoute(history.state);
              if (
                source.detail?.kind === "game" &&
                source.detail.id === party.id
              ) {
                setTab(source.tab);
                setCollection(source.collection);
              }
              closePicture();
              play(session);
            } catch {
              warn("Не удалось восстановить игру после обновления.");
            }
          }
        }
        // Do not block opening the gallery or restoring a game while old
        // surprise thumbnails are regenerated.
        void upgradeMosaicThumbnails(images, (upgraded) =>
          setImages((items) =>
            items.map((item) => (item.id === upgraded.id ? upgraded : item)),
          ),
        );
      })
      .catch(() => warn("Не удалось открыть сохранённую библиотеку."))
      .finally(() => {
        wait(false);
        setReady(true);
      });
  }, []);
  function closePicture() {
    if (picture?.image instanceof ImageBitmap) picture.image.close();
    choose(undefined);
  }
  async function upload(files: File[]) {
    if (!files.length || busy) return;
    setTab("gallery");
    setCollection("custom");
    wait(true);
    warn("");
    let failed = 0;
    for (const file of surpriseImport !== "none" ? shuffled(files) : files) {
      try {
        const image = await importImage(file, undefined, surpriseImport);
        setImages((items) => [...items, image]);
      } catch {
        failed++;
      }
    }
    if (failed)
      warn(
        `Не удалось добавить изображений: ${failed}. Проверьте формат и свободное место в браузере.`,
      );
    wait(false);
  }
  // Back can interrupt decoding a picture or loading a saved party.
  // Never allow an older asynchronous result to reopen a screen.
  function cancelScreenLoad() {
    if (!screenLoad.current) return false;
    screenLoad.current = undefined;
    wait(false);
    return true;
  }
  function beginScreenLoad(fromHistory: boolean) {
    if (busy && !fromHistory) return undefined;
    const token = Symbol();
    screenLoad.current = token;
    wait(true);
    warn("");
    return token;
  }
  function finishScreenLoad(token: symbol) {
    if (screenLoad.current === token) {
      screenLoad.current = undefined;
      wait(false);
    }
  }
  async function selectImage(item: GalleryImage, fromHistory = false) {
    const token = beginScreenLoad(fromHistory);
    if (!token) return false;
    try {
      const image = await openImage(item);
      if (screenLoad.current !== token) {
        if (image instanceof ImageBitmap) image.close();
        return false;
      }
      choose({ item, image });
      return true;
    } catch {
      if (screenLoad.current === token) warn("Не удалось открыть изображение.");
      return false;
    } finally {
      finishScreenLoad(token);
    }
  }
  async function loadSession(
    party: Party,
    items: GalleryImage[],
  ): Promise<Session> {
    const item = items.find((i) => i.id === party.imageId);
    const state = await openParty(party.id);
    if (!item || !state) throw new Error("Missing party or image");
    const image = await openImage(item);
    return {
      ...party,
      image,
      ...state,
      surprise: item.surpriseNumber !== undefined,
    };
  }
  async function resume(party: Party, fromHistory = false) {
    const token = beginScreenLoad(fromHistory);
    if (!token) return false;
    try {
      await lastSave.current;
      if (screenLoad.current !== token) return false;
      const session = await loadSession(party, images);
      if (screenLoad.current !== token) {
        if (session.image instanceof ImageBitmap) session.image.close();
        return false;
      }
      closePicture();
      play(session);
      return true;
    } catch {
      if (screenLoad.current === token) warn("Не удалось восстановить игру.");
      return false;
    } finally {
      finishScreenLoad(token);
    }
  }
  function askDeleteImage(image: GalleryImage) {
    if (busy || image.builtin) return;
    const related = parties.filter((p) => p.imageId === image.id);
    if (related.some((p) => !isPartyFinished(p))) {
      warn(
        "Сначала завершите или удалите незавершённые игры с этим изображением.",
      );
      return;
    }
    setDeleteTarget({ type: "image", item: image });
  }
  async function confirmDelete(target: DeleteTarget) {
    if (busy) return;
    wait(true);
    try {
      await lastSave.current;
      if (target.type === "image") {
        await deleteImage(target.item.id);
        setImages((items) => items.filter((i) => i.id !== target.item.id));
        setParties((items) =>
          items.filter((p) => p.imageId !== target.item.id),
        );
      } else {
        await deleteParty(target.item.id);
        setParties((items) => items.filter((p) => p.id !== target.item.id));
      }
      setDeleteTarget(null);
    } catch {
      warn("Не удалось удалить. Возможно, изображение используется в игры.");
    } finally {
      wait(false);
    }
  }

  return {
    images,
    parties,
    setParties,
    picture,
    tab,
    setTab,
    collection,
    setCollection,
    busy,
    ready,
    cancelScreenLoad,
    surpriseImport,
    setSurpriseImport,
    deleteTarget,
    setDeleteTarget,
    closePicture,
    clearPicture: () => choose(undefined),
    upload,
    selectImage,
    resume,
    askDeleteImage,
    confirmDelete,
  };
}
