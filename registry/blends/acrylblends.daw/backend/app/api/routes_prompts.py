"""Prompt history: what was asked of each engine, newest first.

The frontend records a prompt when it submits a generation; the Create page reads the list for its History panel. A
repeat of the same engine + text only moves it to the top.
"""
from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException

from .. import db

router = APIRouter(prefix="/api/prompts", tags=["prompts"])


@router.get("")
async def list_prompts():
    return {"prompts": db.list_prompts()}


@router.post("")
async def record_prompt(engine: str = Body(..., embed=True), prompt: str = Body(..., embed=True)):
    row = db.record_prompt(engine, prompt)
    if row is None:
        raise HTTPException(status_code=400, detail="a prompt needs a non-empty engine and text")
    return row
