"""Load both parts of the voice pipeline with the installed interpreter."""
import sys
from pathlib import Path

import server


if __name__ == '__main__':
    asr, r4 = map(Path, sys.argv[1:3])
    vocabulary = server.Vocabulary(bool(server.nano_paths(asr)))
    server.load_voice(asr, r4, vocabulary)
    if '--hotwords' in sys.argv and not vocabulary.available:
        raise SystemExit('Fun-ASR Nano failed to load')
    print('Loaded SenseVoice and R4. Hotword support:', vocabulary.available)
