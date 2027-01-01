"""Shared bounded document extraction for study notes and defense rehearsal."""

from __future__ import annotations

import codecs
import io
import threading
import zipfile
from contextlib import nullcontext
from collections.abc import Iterable
from dataclasses import dataclass


TEXT_EXTENSIONS = {".txt", ".md", ".csv", ".py", ".sql", ".ts", ".tsx", ".js", ".jsx", ".json"}


MAX_DOCX_EXPANDED_BYTES = 80 * 1024 * 1024
MAX_DOCX_MEMBER_BYTES = 32 * 1024 * 1024
MAX_DOCX_MEMBERS = 4096
MAX_PDF_STREAM_BYTES = 16 * 1024 * 1024
_document_slots = threading.BoundedSemaphore(2)


class DocumentReadError(ValueError):
    """Only localized, actionable messages from this exception reach the client."""


class DocumentBusy(DocumentReadError):
    pass


def _check_docx(raw: bytes) -> None:
    # Word's compressed container can be tiny while its XML or media is huge.
    # Do not let python-docx expand such a document in the API thread.
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        members=archive.infolist()
        if (len(members)>MAX_DOCX_MEMBERS or
                sum(item.file_size for item in members)>MAX_DOCX_EXPANDED_BYTES or
                any(item.file_size>MAX_DOCX_MEMBER_BYTES for item in members)):
            raise DocumentReadError("Документ слишком велик после распаковки. Разделите DOCX или вставьте текст.")


def _pdf_config():
    import pypdf
    setup=getattr(pypdf,"apply_configuration",None)
    if setup is None:
        # Compatible with older supported installs; those retain their
        # library-provided limits. Deploy current pypdf for tighter bounds.
        return nullcontext()
    return setup(
        maximum_declared_stream_length=MAX_PDF_STREAM_BYTES,
        array_based_stream_maximum_output_length=MAX_PDF_STREAM_BYTES,
        zlib_maximum_output_length=MAX_PDF_STREAM_BYTES,
        lzw_maximum_output_length=MAX_PDF_STREAM_BYTES,
        ascii85_maximum_output_length=MAX_PDF_STREAM_BYTES,
        run_length_maximum_output_length=MAX_PDF_STREAM_BYTES,
        brotli_maximum_output_length=MAX_PDF_STREAM_BYTES,
        page_tree_maximum_entries=20000,
        xform_maximum_invocations_per_extraction=1000,
    )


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
    heavy = ext in {".docx", ".pdf"}
    if heavy and not _document_slots.acquire(blocking=False):
        raise DocumentBusy("Локальная обработка документов занята. Повторите немного позже.")
    try:
        if ext == ".docx":
            from docx import Document
            _check_docx(raw)
            pieces = _word_blocks(Document(io.BytesIO(raw)))
        elif ext == ".pdf":
            from pypdf import PdfReader
            # Scope library decoding limits to this request; never change
            # process-wide settings while another user's file is processed.
            with _pdf_config():
                reader = PdfReader(io.BytesIO(raw))
                count = len(reader.pages)
                omitted_pages = count > max_pages
                if omitted_pages:
                    warnings.append(f"Извлечены первые {max_pages} страниц PDF; разделите документ для остальных страниц.")
                text, clipped = _bounded_join((reader.pages[i].extract_text() or "" for i in range(min(count,max_pages))),max_chars)
                pieces = None
        elif ext in TEXT_EXTENSIONS:
            value, warning = decode_plain_text(raw)
            if warning:
                warnings.append(warning)
            pieces = (value,)
        else:
            raise DocumentReadError("Формат файла не поддерживается. Используйте PDF, DOCX или текстовый файл.")
        if pieces is not None:
            text, clipped = _bounded_join(pieces, max_chars)
    except DocumentReadError:
        raise
    except Exception as exc:
        raise DocumentReadError("Не удалось прочитать файл. Проверьте формат или вставьте текст вручную.") from exc
    finally:
        if heavy:
            _document_slots.release()
    if ext == ".pdf" and not text:
        warnings.append("В PDF не найден текстовый слой; вставьте текст или распознайте скан отдельно.")
    if clipped:
        warnings.append(f"Текст ограничен {max_chars:,} символами; разделите материал для полного анализа.".replace(",", " "))
    return ExtractedDocument(text, warnings, clipped or omitted_pages)
