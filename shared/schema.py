"""Feature names, order and scaling. Every client must use the same schema.

FedAvg averages weights by position, so changing the order or the scaling on
one client silently breaks the global model. Scaling uses fixed constants
because clients cannot share statistics about their private data.
"""
import numpy as np

WINDOW_SECONDS = 10

FEATURES = (
    "files_created",
    "files_written",
    "files_renamed",
    "files_deleted",
    "folders_touched",
    "entropy_increase",
    "high_entropy_share",
    "suspicious_process_starts",
)

# "count" features are log-scaled; the others are divided by their maximum.
_COUNT_MAX = 500.0
_MAXIMUM = {"entropy_increase": 8.0, "high_entropy_share": 1.0}


def scale(raw: np.ndarray) -> np.ndarray:
    """Scale raw features (n_windows, n_features) to roughly 0..1."""
    raw = np.atleast_2d(np.asarray(raw, dtype=float))
    if raw.shape[1] != len(FEATURES):
        raise ValueError(f"expected {len(FEATURES)} features, got {raw.shape[1]}")
    scaled = np.empty_like(raw)
    for i, name in enumerate(FEATURES):
        if name in _MAXIMUM:
            scaled[:, i] = raw[:, i] / _MAXIMUM[name]
        else:
            scaled[:, i] = np.log1p(raw[:, i]) / np.log1p(_COUNT_MAX)
    return scaled
