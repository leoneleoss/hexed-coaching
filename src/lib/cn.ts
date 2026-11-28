import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...arrInputs: ClassValue[]): string {
  return twMerge(clsx(arrInputs));
}
