/**
 * Count primes <= n with a sieve of Eratosthenes.
 * The catalog (Python) and engine (Go) services implement the same algorithm.
 */
export function countPrimes(n: number): number {
  if (n < 2) return 0;
  const composite = new Uint8Array(n + 1);
  let count = 0;
  for (let i = 2; i <= n; i++) {
    if (composite[i]) continue;
    count++;
    for (let j = i * i; j <= n; j += i) composite[j] = 1;
  }
  return count;
}
