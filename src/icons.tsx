import {
  ChevronLeft,
  Menu,
  SquarePlus,
  RotateCcw,
  SlidersHorizontal,
  Scan,
  SquareDashed,
  Broom,
  Eye,
  EyeOff,
  Puzzle,
  Trash2,
} from "lucide-react";

const icons = {
  back: ChevronLeft,
  menu: Menu,
  new: SquarePlus,
  restart: RotateCcw,
  settings: SlidersHorizontal,
  fit: Scan,
  edges: SquareDashed,
  pocket: Broom,
  preview: Eye,
  previewHidden: EyeOff,
  puzzle: Puzzle,
  delete: Trash2,
};

export function GameIcon({ name }: { name: keyof typeof icons }) {
  const Icon = icons[name];
  return (
    <Icon
      className="game-icon"
      size={24}
      strokeWidth={1.8}
      aria-hidden="true"
    />
  );
}
