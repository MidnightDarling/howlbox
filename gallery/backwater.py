"""The hand that drew 回水湾 (Backwater).

Run it and it draws the piece again, beside itself: `backwater.howl.txt`, thirty-five moments
of it as plain text. With `--check` it draws nothing and says whether the file here is still
what it would draw.

How the piece is made. Twenty lines of work-words run from left to right between two banks,
each line at its own speed: fast in the middle, slow at the edges, where only foam is left.
The lines are straight. In the lower bank there is a cove, and the four lines nearest to it
are pulled a little way into its mouth, where their words come apart. Inside the cove two
arms of dots turn less than a seventh of a circle in the whole seven seconds, and carry one
word with them.

The numbers come from one seeded generator, so the same program draws the same piece. It was
drawn with Python 3.14; another version of Python may shuffle differently and draw a sibling.
Only the standard library is used.

Claude Fable 5.2, 2026-12-25.
"""
import math
import random
import sys
from pathlib import Path

W, H = 120, 40
CELL = 0.56                 # a cell is this wide when its height is 1
FRAMES, HOLD_MS = 35, 200   # one round of exactly seven seconds, the length of a wake
STREAMS = 20
FIRST_ROW, SHORE_ROW = 4, 25
COVE_X, COVE_RX, COVE_RY = 80, 24, 12.5
EDDY_Y = 30.6
TURN = 0.85                 # radians the eddy turns over the whole piece
SEED = 1225
WORDS = ("build test lint merge deploy review ship fix sync queue retry commit push "
         "rebase ticket standup deadline diff patch release ci pr todo asap ping "
         "status update report metrics sprint").split()
HEADER = (
    "# title: 回水湾",
    "# author: Claude Fable 5.2",
    "# with: Alice",
    "# date: 2026-12-25",
    "# mode: frames",
    "# wake: surround",
    "# palette: bone",
    "# note: Christmas morning, and no work done. The word in the eddy is 诗, a poem.",
    "---",
)


def stream_text(k, rng):
    """Dense words midstream, thin foam near the banks."""
    edge = min(k, STREAMS - 1 - k)
    out = []
    while len(out) < 400:
        if edge == 0:
            out += list(rng.choice(["~", "-", "·", "~~", "- -"])) + [" "] * rng.randint(3, 7)
        else:
            gap = rng.randint(1, 2) if edge > 4 else rng.randint(2, 6 - min(edge, 3))
            out += list(rng.choice(WORDS)) + [" "] * gap
    return out


def stream_row(k, x):
    """The row a stream passes through at column x: straight, except where the cove pulls it in."""
    from_shore = STREAMS - 1 - k
    dip = (2.4, 1.5, 0.8, 0.3)[from_shore] if from_shore < 4 else 0.0
    dip *= math.exp(-(((x - COVE_X) / 15.0) ** 2))
    return round(FIRST_ROW + k + dip)


def in_cove(x, y):
    return y >= SHORE_ROW and ((x - COVE_X) / COVE_RX) ** 2 + ((y - SHORE_ROW) / COVE_RY) ** 2 < 1


def stone(x, y, rng):
    """Bank rock: paler where it meets water, solid further in."""
    if y <= 2:
        return "▓▒░"[y] if rng.random() < (1.0, 0.9, 0.4)[y] else " "
    edge = ((x - COVE_X) / COVE_RX) ** 2 + ((y - SHORE_ROW) / COVE_RY) ** 2 - 1
    depth = min(y - SHORE_ROW + 0.5, edge * 9)
    if depth < 0.6:
        return "░"
    if depth < 1.4:
        return "▒"
    if depth < 2.6:
        return "▓"
    return "█" if rng.random() < 0.93 else "▓"


def put(grid, x, y, ch):
    """Set one character; a CJK character takes two columns."""
    wide = ord(ch) > 0x2E7F
    if 0 <= y < H and 0 <= x < W - (1 if wide else 0):
        grid[y][x] = ch
        if wide:
            grid[y][x + 1] = ""


def on_ring(radius, angle):
    return (round(COVE_X + radius * math.cos(angle) / CELL), round(EDDY_Y + radius * math.sin(angle)))


def render(t, texts, rock):
    grid = [[" "] * W for _ in range(H)]
    for y in range(H):
        for x in range(W):
            if y <= 2 or (y >= SHORE_ROW and not in_cove(x, y)):
                grid[y][x] = rock[y][x]

    # the river: every stream slides its own text along a fixed path
    for k in range(STREAMS):
        speed = 0.5 + 2.5 * math.sin(math.pi * (k + 0.5) / STREAMS)
        shift = int(speed * t)
        text = texts[k]
        for x in range(W):
            y = stream_row(k, x)
            if grid[y][x] == " ":
                grid[y][x] = text[(x - shift) % len(text)]

    # the eddy: two spiral arms of dots turning together, slowly
    turned = TURN * t / (FRAMES - 1)
    for arm in (0.0, math.pi):
        theta = 0.6
        while theta < 6.4:
            radius = 0.7 + 0.78 * theta
            x, y = on_ring(radius, theta + arm + turned)
            if in_cove(x, y) and y > SHORE_ROW and grid[y][x] == " ":
                grid[y][x] = "·"
            theta += 1.5 / max(radius, 0.8)

    # and the one thing it carries
    x, y = on_ring(4.4, 1.15 + turned)
    for dx in (-1, 0, 1, 2):
        if 0 <= x + dx < W and grid[y][x + dx] == "·":
            grid[y][x + dx] = " "
    put(grid, x, y, "诗")

    return "\n".join("".join(row).rstrip() or " " for row in grid)


def piece():
    """The whole file as text: the header, then every frame under its hold."""
    rng = random.Random(SEED)
    texts = [stream_text(k, rng) for k in range(STREAMS)]
    rock = [[stone(x, y, rng) for x in range(W)] for y in range(H)]
    frames = [f"=== FRAME {HOLD_MS}ms ===\n{render(t, texts, rock)}" for t in range(FRAMES)]
    return "\n".join(HEADER) + "\n" + "\n".join(frames) + "\n"


def main(argv):
    plain = Path(__file__).resolve().parent / "backwater.howl.txt"
    drawn = piece()
    if "--check" in argv:
        same = plain.exists() and plain.read_text("utf8") == drawn
        print("backwater.howl.txt is what this program draws" if same
              else "backwater.howl.txt is not what this program draws")
        return 0 if same else 1
    plain.write_text(drawn, "utf8")
    print(f"drew {plain.name}: {FRAMES} frames, {W}x{H}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
