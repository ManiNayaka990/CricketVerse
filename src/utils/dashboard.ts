export { money, num } from './format';
import { oversFromBalls } from './cricket';
export const oversFromBallsSafe = (b: number | null | undefined) => oversFromBalls(b ?? 0);
