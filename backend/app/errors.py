from typing import Any


class DomainError(Exception):
    """A rule was broken. The API turns this into a JSON error response."""

    status = 422
    code = "invalid"

    def __init__(self, message: str, **details: Any):
        super().__init__(message)
        self.message = message
        self.details = details


class NotFound(DomainError):
    status = 404
    code = "not_found"


class Conflict(DomainError):
    status = 409

    def __init__(self, code: str, message: str, **details: Any):
        super().__init__(message, **details)
        self.code = code
