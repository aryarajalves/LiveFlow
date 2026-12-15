from fastapi import APIRouter
from app.api.v1.endpoints import users, backups, logs, infrastructure, webinars, webinars_recordings_ws, system_audit

api_router = APIRouter()
api_router.include_router(users.router)
api_router.include_router(backups.router)
api_router.include_router(logs.router)
api_router.include_router(infrastructure.router)
api_router.include_router(webinars.router)
api_router.include_router(webinars_recordings_ws.router)
api_router.include_router(system_audit.router)

