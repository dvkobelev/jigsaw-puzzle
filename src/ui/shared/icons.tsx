import iconsStyles from "./icons.module.css";
import {
  ChevronLeft,
  FolderOpen,
  Menu,
  SquarePlus,
  PackagePlus,
  RotateCcw,
  SlidersHorizontal,
  Scan,
  SquareDashed,
  Broom,
  Eye,
  EyeOff,
  Puzzle,
  Trash2,
  Check,
} from "lucide-react";

const icons = {
  back: ChevronLeft,
  folder: FolderOpen,
  menu: Menu,
  new: SquarePlus,
  box: PackagePlus,
  restart: RotateCcw,
  settings: SlidersHorizontal,
  fit: Scan,
  edges: SquareDashed,
  pocket: Broom,
  preview: Eye,
  previewHidden: EyeOff,
  puzzle: Puzzle,
  delete: Trash2,
  done: Check,
};

export function GameIcon({ name }: { name: keyof typeof icons }) {
  const Icon = icons[name];
  return (
    <Icon
      className={iconsStyles.gameIcon}
      size={24}
      strokeWidth={1.8}
      aria-hidden="true"
    />
  );
}
