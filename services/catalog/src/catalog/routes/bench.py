import time

from fastapi import APIRouter, Request

from catalog.models import BenchResult
from catalog.primes import count_primes
from catalog.query import parse_bench_n

router = APIRouter()


@router.get("/bench/primes")
def bench_primes(request: Request) -> BenchResult:
    """Polyglot benchmark contract. Sync handler: CPU-bound work runs in the threadpool."""
    n = parse_bench_n(request.query_params)
    start = time.perf_counter()
    count = count_primes(n)
    duration_ms = round((time.perf_counter() - start) * 1000, 3)
    return BenchResult(n=n, count=count, duration_ms=duration_ms)
