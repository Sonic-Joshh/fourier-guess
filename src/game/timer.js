/**
 * Stage timer that follows the drawing instead of the clock: a stage lasts as long as the pen
 * takes to draw the shape and go round it again (`passes` times in total), plus a short buffer.
 * Pure function so it can be tested; the UI feeds it the renderer's progress.
 *
 * @param {{progress:number, passes:number, secondsPerPass:number, buffer:number, bufferElapsed:number}} p
 *   progress: loops the pen has completed (0 = start, 1 = first drawing done, …)
 *   secondsPerPass: seconds for one loop at the current speed
 *   bufferElapsed: seconds spent after the last pass finished
 * @returns {{left:number, total:number, done:boolean}} seconds left, seconds in the whole stage
 */
export function stageTimer({ progress, passes, secondsPerPass, buffer, bufferElapsed }) {
  const per = Math.max(0, secondsPerPass);
  const n = Math.max(1, passes);
  const total = n * per + Math.max(0, buffer);
  const drawLeft = Math.max(0, n - Math.max(0, progress)) * per;
  const left = drawLeft + Math.max(0, buffer - bufferElapsed);
  return { left, total, done: left <= 0 };
}
