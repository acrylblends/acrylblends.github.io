"""Folders: one level of grouping in the library, beside the tags and the collections.

A track is in at most one folder (folder_id on the track, NULL = none); a folder is a name, and deleting it leaves its
tracks in the library.
"""
from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException

from .. import db

router = APIRouter(prefix="/api/folders", tags=["folders"])

MAX_NAME = 80


def _clean_name(name: str) -> str:
    name = " ".join((name or "").split())[:MAX_NAME]
    if not name:
        raise HTTPException(status_code=400, detail="a folder needs a name")
    return name


@router.get("")
async def list_folders():
    return {"data": db.list_folders()}


@router.post("")
async def create_folder(name: str = Body(..., embed=True)):
    folder_id = db.insert_folder(_clean_name(name))
    return next(f for f in db.list_folders() if f["id"] == folder_id)


@router.put("/{folder_id}")
async def rename_folder(folder_id: int, name: str = Body(..., embed=True)):
    if not db.rename_folder(folder_id, _clean_name(name)):
        raise HTTPException(status_code=404, detail="folder not found")
    return next(f for f in db.list_folders() if f["id"] == folder_id)


@router.delete("/{folder_id}")
async def delete_folder(folder_id: int):
    """Removes the folder; its tracks stay in the library."""
    if not db.delete_folder(folder_id):
        raise HTTPException(status_code=404, detail="folder not found")
    return {"deleted": True}


@router.put("/{folder_id}/tracks/{track_id}")
async def move_track(folder_id: int, track_id: int):
    if not db.set_track_folder(track_id, folder_id):
        raise HTTPException(status_code=404, detail="folder or track not found")
    return {"moved": True, "folder_id": folder_id, "track_id": track_id}


@router.delete("/{folder_id}/tracks/{track_id}")
async def take_track_out(folder_id: int, track_id: int):
    folder = next((f for f in db.list_folders() if f["id"] == folder_id), None)
    if folder is None:
        raise HTTPException(status_code=404, detail="folder not found")
    if not db.set_track_folder(track_id, None):
        raise HTTPException(status_code=404, detail="track not found")
    return {"removed": True}
