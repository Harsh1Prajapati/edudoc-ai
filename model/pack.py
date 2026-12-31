"""Packs the word vectors of minishlab/potion-base-8M (MIT licence) into two small files for the browser.

python model/pack.py <folder with model.safetensors and tokenizer.json>
"""

import json
import struct
import sys
from pathlib import Path

import numpy as np

SIZE = 128  # The vectors are sorted by importance, so the first half says nearly as much as the whole.
source, out = Path(sys.argv[1]), Path(__file__).parent.parent / "public/words"

raw = (source / "model.safetensors").read_bytes()
length = struct.unpack("<Q", raw[:8])[0]
head = json.loads(raw[8 : 8 + length])
name, info = next((k, v) for k, v in head.items() if k != "__metadata__")
start, end = info["data_offsets"]
full = np.frombuffer(raw[8 + length + start : 8 + length + end], dtype={"F32": "<f4", "F16": "<f2"}[info["dtype"]]).reshape(info["shape"])

tokenizer = json.loads((source / "tokenizer.json").read_text(encoding="utf-8"))["model"]
words = sorted(tokenizer["vocab"], key=tokenizer["vocab"].get)
assert tokenizer["type"] == "WordPiece" and len(words) == len(full), (tokenizer["type"], len(words), full.shape)

small = full[:, :SIZE]
scale = np.abs(small).max()
packed = np.clip(np.round(small / scale * 127), -127, 127).astype(np.int8)
out.mkdir(parents=True, exist_ok=True)
(out / "vectors.bin").write_bytes(packed.tobytes())
(out / "words.txt").write_text("\n".join(words), encoding="utf-8", newline="\n")


def likeness(vectors: np.ndarray, pairs: np.ndarray) -> np.ndarray:
    """Compares made-up sentences of eight words each."""
    sums = vectors.astype(np.float32)[pairs].sum(axis=2)
    sums /= np.linalg.norm(sums, axis=2, keepdims=True)
    return (sums[:, 0] * sums[:, 1]).sum(axis=1)


pairs = np.random.default_rng(1).integers(2000, 12000, (20000, 2, 8))
pairs[:, 1, :3] = pairs[:, 0, :3]
print(name, full.shape, "to", packed.shape, f"{packed.nbytes / 1e6:.1f} MB, agreement {np.corrcoef(likeness(full, pairs), likeness(packed, pairs))[0, 1]:.3f}")
