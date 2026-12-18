"""Request pacing and non-sensitive SDK log counters for standalone runs."""
from contextlib import contextmanager
import logging
import re
import time


class RequestPacer:
    def __init__(self, interval):
        self.interval = interval
        self.next_start = 0.0
        self.wait = 0.0

    def before_request(self):
        delay = self.next_start - time.monotonic()
        if delay > 0:
            time.sleep(delay)
            self.wait += delay
        self.next_start = time.monotonic() + self.interval


class RetryStats(logging.Handler):
    def __init__(self):
        super().__init__(logging.INFO)
        self.count = 0
        self.seconds = 0.0
        self.limited = 0

    def emit(self, record):
        message = record.getMessage()
        if record.name in ("httpx", "httpx2"):
            if "api.groq.com/" in message and re.search(r"HTTP/\S+ 429\b", message):
                self.limited += 1
            return
        match = re.search(r"Retrying request .* in ([0-9.]+) seconds", message)
        if match:
            self.count += 1
            self.seconds += float(match[1])

    @contextmanager
    def capture(self):
        names = ("openai._base_client", "groq._base_client", "httpx", "httpx2")
        levels = {}
        try:
            for name in names:
                logger = logging.getLogger(name)
                levels[logger] = logger.level
                logger.addHandler(self)
                logger.setLevel(logging.INFO)
            yield
        finally:
            for logger, level in levels.items():
                logger.removeHandler(self)
                logger.setLevel(level)
