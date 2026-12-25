"""The event record that the simulator writes and the client reads."""
from dataclasses import astuple, dataclass, fields


@dataclass(slots=True)
class Event:
    operation: str  # create, write, rename, delete or process_start
    path: str
    process: str
    parent: str
    entropy_before: float  # 0 (very ordered) to 8 (random-looking)
    entropy_after: float

    def row(self) -> tuple:
        return astuple(self)


EVENT_COLUMNS = tuple(f.name for f in fields(Event))
