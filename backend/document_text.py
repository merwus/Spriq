"""Shared bounded document extraction for study notes and defense rehearsal."""

from __future__ import annotations

import codecs
import io
from collections.abc import Iterable
from dataclasses import dataclass


TEXT_EXTENSIONS = {".txt", ".md", ".csv", ".py", ".sql", ".ts", ".tsx", ".js", ".jsx", ".json"}


class DocumentReadError(ValueError):
    """Only localized, actionable messages from this exception reach the client."""


@dataclass
class ExtractedDocument:
    text: str
    warnings: list[str]
    truncated: bool


def decode_plain_text(raw: bytes) -> tuple[str, str | None]:
    warning = None
    if raw.startswith((codecs.BOM_UTF32_LE, codecs.BOM_UTF32_BE)):
        decoded = raw.decode("utf-32")
    elif raw.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
        decoded = raw.decode("utf-16")
    else:
        try:
            decoded = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            decoded = raw.decode("cp1251")
            warning = "Текст прочитан с резервной кодировкой Windows-1251; проверьте символы."
    if "\x00" in decoded:
        raise DocumentReadError("Не удалось прочитать текст. Сохраните файл в UTF-8 или UTF-16 с BOM.")
    return decoded, warning


def _word_blocks(container):
    from docx.table import Table

    for block in container.iter_inner_content():
        if isinstance(block, Table):
            # Merged cells can be surfaced repeatedly across rows or columns.
            # Keep element references (not Python ids) for this table only.
            seen = set()
            for row in block.rows:
                for cell in row.cells:
                    if cell._tc not in seen:
                        seen.add(cell._tc)
                        yield from _word_blocks(cell)
        elif block.text.strip():
            yield block.text


def _bounded_join(pieces: Iterable[str], limit: int) -> tuple[str, bool]:
    result = []
    remaining = limit
    for piece in pieces:
        if not piece.strip():
            continue
        chunk = ("\n" if result else "") + piece
        if len(chunk) > remaining:
            result.append(chunk[:remaining])
            return "".join(result).strip(), True
        result.append(chunk)
        remaining -= len(chunk)
    return "".join(result).strip(), False


def extract_document(raw: bytes, ext: str, *, max_chars: int, max_pages: int) -> ExtractedDocument:
    warnings: list[str] = []
    omitted_pages = False
    try:
        if ext == ".docx":
            from docx import Document
            pieces = _word_blocks(Document(io.BytesIO(raw)))
        elif ext == ".pdf":
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(raw))
            count = len(reader.pages)
            omitted_pages = count > max_pages
            if omitted_pages:
                warnings.append(f"Извлечены первые {max_pages} страниц PDF; разделите документ для остальных страниц.")
            pieces = (reader.pages[i].extract_text() or "" for i in range(min(count, max_pages)))
        elif ext in TEXT_EXTENSIONS:
            value, warning = decode_plain_text(raw)
            if warning:
                warnings.append(warning)
            pieces = (value,)
        else:
            raise DocumentReadError("Формат файла не поддерживается. Используйте PDF, DOCX или текстовый файл.")
        text, clipped = _bounded_join(pieces, max_chars)
    except DocumentReadError:
        raise
    except Exception as exc:
        raise DocumentReadError("Не удалось прочитать файл. Проверьте формат или вставьте текст вручную.") from exc
    if ext == ".pdf" and not text:
        warnings.append("В PDF не найден текстовый слой; вставьте текст или распознайте скан отдельно.")
    if clipped:
        warnings.append(f"Текст ограничен {max_chars:,} символами; разделите материал для полного анализа.".replace(",", " "))
    return ExtractedDocument(text, warnings, clipped or omitted_pages)
