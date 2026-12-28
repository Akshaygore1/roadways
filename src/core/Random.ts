/** Repeatable 0 to 1 sequence for anything that must look the same after a reload. */
export function randomSequence(seed: number): () => number {
  let state = (seed ^ 0x519f382b) >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
