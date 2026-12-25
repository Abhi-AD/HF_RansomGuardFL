"""What the file scanner looks at, and how a dataset row becomes model inputs.

Two kinds of column are used: the program's header (readable without running
it) and counts of what it did when run in a sandbox. The dataset also has
columns such as `processes_malicious`, which are the sandbox's own verdicts.
They nearly give the answer away, so the model never sees them.
"""
import math

import numpy as np

HEADER = (
    "EntryPoint", "bytes_on_last_page", "pages_in_file", "relocations", "size_of_header",
    "min_extra_paragraphs", "max_extra_paragraphs", "init_ss_value", "init_sp_value",
    "init_ip_value", "init_cs_value", "over_lay_number", "oem_identifier", "address_of_ne_header",
    "SizeOfCode", "SizeOfInitializedData", "SizeOfUninitializedData", "AddressOfEntryPoint",
    "BaseOfCode", "BaseOfData", "ImageBase", "SectionAlignment", "FileAlignment",
    "OperatingSystemVersion", "ImageVersion", "SizeOfImage", "SizeOfHeaders", "Checksum",
    "SizeofStackReserve", "SizeofStackCommit", "SizeofHeapCommit", "SizeofHeapReserve",
    "LoaderFlags", "text_VirtualSize", "text_VirtualAddress", "text_SizeOfRawData",
    "text_PointerToRawData", "text_PointerToRelocations", "text_PointerToLineNumbers",
    "rdata_VirtualSize", "rdata_VirtualAddress", "rdata_SizeOfRawData", "rdata_PointerToRawData",
    "rdata_PointerToRelocations", "rdata_PointerToLineNumbers",
)

# Plain names, also used to explain a verdict.
BEHAVIOUR = {
    "registry_read": "Windows settings read",
    "registry_write": "Windows settings changed",
    "registry_delete": "Windows settings deleted",
    "registry_total": "Windows settings touched",
    "network_dns": "Web addresses looked up",
    "network_http": "Web requests made",
    "network_connections": "Network connections opened",
    "total_procsses": "Programs started",  # the dataset spells it this way
    "files_text": "Text files handled",
    "dlls_calls": "Code libraries loaded",
    "apis": "Windows functions used",
}

NUMERIC = (*HEADER, *BEHAVIOUR)

# (column, text to look for)
FLAGS = (
    ("DllCharacteristics", "DYNAMIC_BASE"),
    ("DllCharacteristics", "NX_COMPAT"),
    ("DllCharacteristics", "NO_SEH"),
    ("DllCharacteristics", "TERMINAL_SERVER_AWARE"),
    ("DllCharacteristics", "HIGH_ENTROPY_VA"),
    ("DllCharacteristics", "GUARD_CF"),
    ("PEType", "PE32+"),
    ("Subsystem", "GUI"),
    ("text_Characteristics", "MEM_WRITE"),
)

# Each number becomes a row of yes/no answers: "is it bigger than 2^t?". The
# thresholds are fixed, so every machine encodes alike without sharing statistics.
THRESHOLDS = np.arange(0, 32, 2)
INPUTS = len(NUMERIC) * len(THRESHOLDS) + len(FLAGS)


def number(text: str) -> float:
    try:
        value = float(int(text, 16)) if text.lower().startswith("0x") else float(text)
    except ValueError:
        return 0.0
    return value if math.isfinite(value) else 0.0


def values(row: dict) -> np.ndarray:
    """A dataset row as plain numbers: the numeric columns, then the flags."""
    return np.array([number(row[name]) for name in NUMERIC]
                    + [float(text in row[column]) for column, text in FLAGS])


def encode(raw: np.ndarray) -> np.ndarray:
    """Turn `values` rows (n, columns) into model inputs (n, INPUTS)."""
    raw = np.atleast_2d(raw)
    size = np.log2(1 + np.maximum(raw[:, : len(NUMERIC)], 0))
    bins = (size[:, :, None] > THRESHOLDS).reshape(len(raw), -1)
    return np.hstack([bins.astype(float), raw[:, len(NUMERIC):]])
