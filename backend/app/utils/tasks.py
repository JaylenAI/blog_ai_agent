import asyncio
from collections.abc import Coroutine, Iterable
from typing import Any


async def gather_within[T](
    coroutines: Iterable[Coroutine[Any, Any, T]], seconds: float | None
) -> list[T | BaseException]:
    """함께 돌려 정한 시간까지 끝난 결과를 모은다.

    늦은 것은 취소하고 그 자리에 예외를 넣는다. 부른 쪽이 취소돼도 남겨 두지 않는다.
    """
    tasks = [asyncio.create_task(coroutine) for coroutine in coroutines]
    try:
        await asyncio.wait(tasks, timeout=seconds)
    finally:
        for task in tasks:
            task.cancel()
        results = await asyncio.gather(*tasks, return_exceptions=True)
    return results
