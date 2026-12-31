import { useSyncExternalStore, type RefObject } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { ChevronDown } from "lucide-react";
import { settings, changePocketSizeAtom } from "../../app/settings/settings";
import {
  edgeGuardOptions,
  recommendedEdgeGuard,
} from "../../app/settings/edge-guard";

import { Modal } from "../shared/modal";
import { rotationGestureLabels } from "../shared/rotation-gesture-labels";
import { RangeSetting } from "./range-setting";
import { boardPalette, defaultBackground } from "../../engine/rendering/colors";
import {
  defaultTouchTolerance,
  defaultMouseTolerance,
} from "../../engine/input/hit";
import {
  defaultSnapTolerance,
  defaultAngleTolerance,
  maxAngleTolerance,
} from "../../engine/board/assembly";
import { validRotationGesture } from "../../engine/input/double-tap";
import { validPocketMode, defaultPocketSize } from "../../engine/pocket/pocket";
import {
  defaultRasterQuality,
  defaultRasterTarget,
  rasterTargetOptions,
  autoRasterBudget,
  budgetMiB,
  rasterBudgetOptions,
  rasterQualityOptions,
  type RasterInfo,
} from "../../engine/rendering/raster";
import {
  autoRenderQuality,
  deviceRatio,
  renderQualityOptions,
  renderRatio,
  watchDeviceRatio,
} from "../../engine/rendering/display";
import buttonsStyles from "../shared/buttons.module.css";
import settingsStyles from "./settings-dialog.module.css";

const rasterQualityLabels: Record<
  (typeof rasterQualityOptions)[number],
  string
> = {
  100: "Без увеличения",
  150: "Низкое",
  200: "Среднее",
  250: "Высокое",
  300: "Максимальное",
};

export function SettingsDialog({
  open,
  onClose,
  menuTrigger,
  activeGame,
  effectiveGuard,
  rasterInfo,
  sidePitch,
}: {
  open: boolean;
  onClose: () => void;
  menuTrigger: RefObject<HTMLButtonElement | null>;
  activeGame: boolean;
  effectiveGuard: number;
  rasterInfo?: RasterInfo;
  sidePitch: number;
}) {
  const [background, changeBackground] = useAtom(settings.background);
  const [edgeGuard, changeEdgeGuard] = useAtom(settings.edgeGuard);
  const [touchTolerance, changeTouchTolerance] = useAtom(
    settings.touchTolerance,
  );
  const [mouseTolerance, changeMouseTolerance] = useAtom(
    settings.mouseTolerance,
  );
  const [snapTolerance, changeSnapTolerance] = useAtom(settings.snapTolerance);
  const [angleTolerance, changeAngleTolerance] = useAtom(
    settings.angleTolerance,
  );
  const [rotationGesture, changeRotationGesture] = useAtom(
    settings.rotationGesture,
  );
  const [overlapEffect, changeOverlapEffect] = useAtom(settings.overlapEffect);
  const [pocketEnabled, changePocket] = useAtom(settings.pocketEnabled);
  const [pocketMode, setPocketMode] = useAtom(settings.pocketMode);
  const [renderQuality, changeRenderQuality] = useAtom(settings.renderQuality);
  const [pixelAlignDrag, changePixelAlignDrag] = useAtom(
    settings.pixelAlignDrag,
  );
  const dpr = useSyncExternalStore(watchDeviceRatio, deviceRatio);
  const actualRenderQuality = Math.round(renderRatio(renderQuality, dpr) * 100);
  const [rasterQuality, changeRasterQuality] = useAtom(settings.rasterQuality);
  const [rasterTarget, changeRasterTarget] = useAtom(settings.rasterTarget);
  const [rasterBudget, changeRasterBudget] = useAtom(settings.rasterBudget);
  const pocketSize = useAtomValue(settings.pocketSize);
  const changePocketSize = useSetAtom(changePocketSizeAtom);
  return (
    <Modal
      open={open}
      onOpenChange={(open) => !open && onClose()}
      title="Настройки"
      className={settingsStyles.settingsDialog}
      returnFocus={menuTrigger}
    >
      <label className={settingsStyles.backgroundSetting}>
        Цвет фона
        <span className={settingsStyles.colorControl}>
          <span>{background.toUpperCase()}</span>
          <input
            aria-label="Цвет фона"
            type="color"
            value={background}
            onChange={(e) => changeBackground(e.target.value)}
          />
        </span>
      </label>
      <div className={settingsStyles.swatches} aria-label="Готовые цвета">
        {["#eceeeb", "#d4d7da", "#8b959f", "#3c444b", "#273b35", "#baa98d"].map(
          (color) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={background === color}
              style={{ background: color }}
              onClick={() => changeBackground(color)}
            />
          ),
        )}
      </div>
      <div className={settingsStyles.colorPreview} style={{ background }}>
        <div
          style={{
            background: boardPalette(background).field,
          }}
        />
      </div>
      <button
        className={buttonsStyles.start}
        onClick={() => changeBackground(defaultBackground)}
      >
        Сбросить цвет
      </button>
      <label className={settingsStyles.pocketSetting}>
        Карман для деталей
        <input
          type="checkbox"
          checked={pocketEnabled}
          onChange={(e) => changePocket(e.target.checked)}
        />
      </label>
      <label className={settingsStyles.pocketPositionSetting}>
        Расположение кармана
        <select
          value={pocketMode}
          disabled={!pocketEnabled}
          onChange={(e) => setPocketMode(validPocketMode(e.target.value))}
        >
          <option value="auto">Авто</option>
          <option value="bottom">Снизу</option>
          <option value="right">Справа</option>
        </select>
      </label>
      <RangeSetting
        id="pocket-size"
        label="Размер деталей в кармане"
        value={pocketSize}
        min={60}
        max={150}
        step={5}
        unit="%"
        onChange={(value) => changePocketSize({ value, sidePitch })}
        hint={`По умолчанию: ${defaultPocketSize}%. Крупные детали автоматически увеличиваются.`}
      />
      <div className={settingsStyles.touchSetting}>
        <label htmlFor="edge-guard">Защита от случайных системных жестов</label>
        <select
          id="edge-guard"
          className={settingsStyles.settingSelect}
          value={edgeGuard}
          aria-describedby="edge-guard-hint"
          onChange={(e) => changeEdgeGuard(Number(e.target.value))}
        >
          {edgeGuardOptions.map((value) => (
            <option key={value} value={value}>
              {value === 0
                ? "Выкл."
                : `${value} px${value === recommendedEdgeGuard ? " (рекомендуется)" : ""}`}
            </option>
          ))}
        </select>
        <small id="edge-guard-hint">
          Оставляет неактивную рамку вокруг игры, чтобы реже задевать системные
          жесты.{" "}
          {effectiveGuard !== edgeGuard &&
            `Сейчас: ${effectiveGuard} px из-за размера окна.`}
        </small>
      </div>
      <div className={settingsStyles.touchSetting}>
        <label htmlFor="rotation-gesture">Поворот деталей</label>
        <select
          id="rotation-gesture"
          className={settingsStyles.settingSelect}
          value={rotationGesture}
          onChange={(e) =>
            changeRotationGesture(validRotationGesture(e.target.value))
          }
        >
          <option value="single">{rotationGestureLabels.single}</option>
          <option value="double">{rotationGestureLabels.double}</option>
        </select>
        <small>В партиях с вращением. Поворот по часовой стрелке.</small>
      </div>
      <details className={settingsStyles.advanced}>
        <summary>
          Расширенные настройки
          <ChevronDown size={20} aria-hidden="true" />
        </summary>
        <div className={settingsStyles.touchSetting}>
          <label htmlFor="render-quality">
            Качество отрисовки
            <output id="render-quality-current" htmlFor="render-quality">
              Сейчас: {actualRenderQuality}%
            </output>
          </label>
          <select
            id="render-quality"
            className={settingsStyles.settingSelect}
            value={renderQuality}
            aria-describedby="render-quality-current render-quality-hint"
            onChange={(e) => changeRenderQuality(Number(e.target.value))}
          >
            {renderQualityOptions.map((value) => (
              <option key={value} value={value}>
                {value === 0
                  ? `Авто (до ${autoRenderQuality}%)`
                  : `До ${value}%`}
              </option>
            ))}
          </select>
          <small id="render-quality-hint">
            Разрешение игрового поля и кармана. Уменьшение снижает нагрузку, не
            меняя кэш деталей.
          </small>
        </div>
        <div>
          <label className={settingsStyles.pocketSetting}>
            Выравнивание при перетаскивании
            <input
              type="checkbox"
              checked={pixelAlignDrag}
              aria-describedby="pixel-align-drag-hint"
              onChange={(e) => changePixelAlignDrag(e.target.checked)}
            />
          </label>
          <small id="pixel-align-drag-hint">
            Привязка отдельного слоя детали к физическим пикселям экрана. Может
            повысить чёткость, но сделать медленное движение менее плавным.
          </small>
        </div>
        <div className={settingsStyles.touchSetting}>
          <label htmlFor="raster-quality">
            Повышение чёткости мелких деталей
          </label>
          <select
            id="raster-quality"
            className={settingsStyles.settingSelect}
            value={rasterQuality}
            aria-describedby="raster-quality-hint"
            onChange={(e) => changeRasterQuality(Number(e.target.value))}
          >
            {rasterQualityOptions.map((value) => (
              <option key={value} value={value}>
                {rasterQualityLabels[value]}
                {value === defaultRasterQuality ? " (по умолчанию)" : ""}
              </option>
            ))}
          </select>
          <small id="raster-quality-hint">
            Улучшает чёткость контура и рельефа при приближении. Уровень задаёт
            максимальное увеличение разрешения текстуры, но не добавляет
            подробностей исходной фотографии.
          </small>
          {activeGame && rasterInfo && (
            <small role="status">
              Фактически: {Math.round(rasterInfo.scale * 100)}%
              {rasterInfo.scale === 1
                ? " (без увеличения)"
                : rasterInfo.scale < 1
                  ? " (уменьшено)"
                  : " (увеличено)"}{" "}
              · {rasterInfo.width} × {rasterInfo.height} px
            </small>
          )}
        </div>
        <div className={settingsStyles.touchSetting}>
          <label htmlFor="raster-target">Целевой размер мелких деталей</label>
          <select
            id="raster-target"
            className={settingsStyles.settingSelect}
            value={rasterTarget}
            disabled={rasterQuality === 100}
            aria-describedby="raster-target-hint"
            onChange={(e) => changeRasterTarget(Number(e.target.value))}
          >
            {rasterTargetOptions.map((value) => (
              <option key={value} value={value}>
                {value} px
                {value === defaultRasterTarget ? " (по умолчанию)" : ""}
              </option>
            ))}
          </select>
          <small id="raster-target-hint">
            Короткая сторона детали увеличивается до этого размера с учётом
            выбранного уровня чёткости и лимита кэша. Детали крупнее цели не
            увеличиваются.
          </small>
        </div>
        <div className={settingsStyles.touchSetting}>
          <label htmlFor="raster-budget">Лимит кэша деталей</label>
          <select
            id="raster-budget"
            className={settingsStyles.settingSelect}
            value={rasterBudget}
            onChange={(e) => changeRasterBudget(Number(e.target.value))}
          >
            {rasterBudgetOptions.map((value) => (
              <option key={value} value={value}>
                {value === 0
                  ? `Авто (≈ ${budgetMiB(autoRasterBudget(matchMedia("(pointer: coarse)").matches))} МиБ)`
                  : `${value} Мп (≈ ${budgetMiB(value)} МиБ)`}
              </option>
            ))}
          </select>
          <small>
            Высокий лимит может замедлить создание деталей и вызвать
            перезагрузку вкладки из-за нехватки памяти.
          </small>
          {activeGame && rasterInfo && (
            <small role="status">
              Кэш деталей ≈ {Math.round((rasterInfo.pixels * 4) / 1048576)} МиБ
            </small>
          )}
        </div>
        <RangeSetting
          id="touch-tolerance"
          label="Допуск касания"
          value={touchTolerance}
          max={24}
          unit=" px"
          onChange={changeTouchTolerance}
          hint={`По умолчанию: ${defaultTouchTolerance} px`}
        />
        <RangeSetting
          id="mouse-tolerance"
          label="Допуск мыши"
          value={mouseTolerance}
          max={24}
          unit=" px"
          onChange={changeMouseTolerance}
          hint={`По умолчанию: ${defaultMouseTolerance} px`}
        />
        <RangeSetting
          id="snap-tolerance"
          label="Дальность сцепления"
          value={snapTolerance}
          max={50}
          unit="%"
          onChange={changeSnapTolerance}
          hint={`От меньшей стороны детали. По умолчанию: ${defaultSnapTolerance}%.`}
        />
        <RangeSetting
          id="angle-tolerance"
          label="Допуск угла сцепления"
          value={angleTolerance}
          max={maxAngleTolerance}
          unit="°"
          onChange={changeAngleTolerance}
          hint={`Только для партий с вращением. По умолчанию: ${defaultAngleTolerance}°. При сцеплении деталь выравнивается автоматически.`}
        />
        <div>
          <label className={settingsStyles.pocketSetting}>
            Тень при наложении деталей
            <input
              type="checkbox"
              checked={overlapEffect === "shadow"}
              aria-describedby="overlap-effect-hint"
              onChange={(e) =>
                changeOverlapEffect(e.target.checked ? "shadow" : "off")
              }
            />
          </label>
          <small id="overlap-effect-hint">
            Видно после отпускания без сцепления, если деталь целиком лежит
            поверх других.
          </small>
        </div>
      </details>
    </Modal>
  );
}
