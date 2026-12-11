from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from logger import get_logger

logger = get_logger("exceptions")


class AppError(Exception):
    status_code: int = 400
    error_code: str = "APP_ERROR"

    def __init__(self, detail: str) -> None:
        self.detail = detail
        super().__init__(detail)


class InvalidRequestError(AppError):
    status_code = 400
    error_code = "INVALID_REQUEST"


class ResourceNotFoundError(AppError):
    status_code = 404
    error_code = "RESOURCE_NOT_FOUND"


class GraphStoreError(AppError):
    status_code = 500
    error_code = "GRAPH_STORE_ERROR"


class LLMUpstreamError(AppError):
    status_code = 502
    error_code = "LLM_UPSTREAM_ERROR"


class LLMOutputParseError(AppError):
    status_code = 502
    error_code = "LLM_OUTPUT_PARSE_ERROR"


class RateLimitExceededError(AppError):
    status_code = 429
    error_code = "RATE_LIMITED"


class LLMTimeoutError(AppError):
    status_code = 504
    error_code = "LLM_TIMEOUT"


class ContextLengthExceededError(AppError):
    status_code = 400
    error_code = "CONTEXT_LENGTH_EXCEEDED"


class ConfigError(AppError):
    status_code = 500
    error_code = "CONFIG_ERROR"


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        req_id = getattr(request.state, "request_id", "-")
        logger.warning(
            "AppError | code=%s | status=%d | detail=%s",
            exc.error_code,
            exc.status_code,
            exc.detail,
            extra={"error_code": exc.error_code, "status_code": exc.status_code},
        )
        return JSONResponse(
            status_code=exc.status_code,
            headers={"X-Request-ID": req_id},
            content={
                "detail": exc.detail,
                "error_code": exc.error_code,
                "request_id": req_id,
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        req_id = getattr(request.state, "request_id", "-")
        fields = [
            {
                "loc": ".".join(str(part) for part in err.get("loc", [])),
                "msg": err.get("msg", "Invalid value"),
            }
            for err in exc.errors()
        ]
        logger.warning(
            "ValidationError | path=%s | errors=%d",
            request.url.path,
            len(fields),
            extra={"error_code": "VALIDATION_ERROR", "status_code": 422},
        )
        return JSONResponse(
            status_code=422,
            headers={"X-Request-ID": req_id},
            content={
                "detail": "Request validation failed.",
                "error_code": "VALIDATION_ERROR",
                "errors": fields,
                "request_id": req_id,
            },
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        req_id = getattr(request.state, "request_id", "-")
        logger.warning(
            "HTTPException | status=%d | path=%s | detail=%s",
            exc.status_code,
            request.url.path,
            exc.detail,
            extra={"error_code": "HTTP_ERROR", "status_code": exc.status_code},
        )
        return JSONResponse(
            status_code=exc.status_code,
            headers={"X-Request-ID": req_id},
            content={
                "detail": str(exc.detail),
                "error_code": "HTTP_ERROR",
                "request_id": req_id,
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        req_id = getattr(request.state, "request_id", "-")
        logger.exception(
            "Unhandled error | path=%s",
            request.url.path,
            extra={"path": request.url.path, "error_type": type(exc).__name__},
        )
        return JSONResponse(
            status_code=500,
            headers={"X-Request-ID": req_id},
            content={
                "detail": "Internal server error.",
                "error_code": "INTERNAL_ERROR",
                "request_id": req_id,
            },
        )
