"""Common dependencies: pagination (01 §1.2) and request id echo."""

from dataclasses import dataclass

from fastapi import Query, Request


@dataclass(frozen=True)
class Pagination:
    page: int
    pageSize: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.pageSize


def pagination(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize"),
) -> Pagination:
    return Pagination(page=page, pageSize=page_size)


def get_request_id(request: Request) -> str:
    return request.headers.get("X-Request-ID", "")
