import {
  Bird,
  Bug,
  Cat,
  Dog,
  Fish,
  Rabbit,
  Rat,
  Shrimp,
  Snail,
  Squirrel,
  Turtle,
  Worm,
} from "lucide-react";
import { surpriseAnimal } from "../../library/images/surprise";

const animals = {
  bird: Bird,
  bug: Bug,
  cat: Cat,
  dog: Dog,
  fish: Fish,
  rabbit: Rabbit,
  rat: Rat,
  shrimp: Shrimp,
  snail: Snail,
  squirrel: Squirrel,
  turtle: Turtle,
  worm: Worm,
};

export function SurpriseAnimal({
  surpriseNumber,
  className,
}: {
  surpriseNumber: number;
  className?: string;
}) {
  const animal = surpriseAnimal(surpriseNumber);
  const Icon = animals[animal];
  return (
    <Icon
      className={className}
      data-surprise-animal={animal}
      aria-hidden="true"
      strokeWidth={1.8}
    />
  );
}
