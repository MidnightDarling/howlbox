"""Exercise the front page and its two manuals: there in every language the interface speaks, and no link in them leads nowhere."""
import re
import unittest
from pathlib import Path

from languages import LANGUAGES

ROOT = Path(__file__).resolve().parent.parent
FRONT, *MANUALS = ("README", "docs/usage", "docs/gallery")


def page(name, code):
    """A page in one language. English has no code in its name."""
    return ROOT / (f"{name}.md" if code == "en" else f"{name}.{code}.md")


def places(text):
    """Where a page leads: its links and pictures, in Markdown and in HTML."""
    return {place for found in re.findall(r'\]\(([^)\s]+)\)|(?:href|src|srcset)="([^"]+)"', text) for place in found if place}


def sections(text):
    """The names GitHub gives a page's headings. A line in a block of code is none."""
    prose = re.sub(r"^```.*?^```$", "", text, flags=re.M | re.S)
    return {re.sub(r"[^\w -]", "", heading.strip().lower()).replace(" ", "-") for heading in re.findall(r"^#+ (.+)$", prose, re.M)}


class FrontPages(unittest.TestCase):
    def test_every_language_has_each_page_and_each_leads_to_the_same_page_in_the_others(self):
        for name in (FRONT, *MANUALS):
            for code in LANGUAGES:
                with self.subTest(page=page(name, code).name):
                    self.assertLessEqual({page(name, other).name for other in LANGUAGES}, places(page(name, code).read_text("utf8")))

    def test_a_front_page_and_its_manuals_lead_to_each_other_in_one_language(self):
        for code in LANGUAGES:
            front = page(FRONT, code)
            for manual in (page(name, code) for name in MANUALS):
                with self.subTest(page=manual.name):
                    self.assertIn(manual.relative_to(ROOT).as_posix(), places(front.read_text("utf8")))
                    self.assertIn(f"../{front.name}", places(manual.read_text("utf8")))

    def test_every_place_they_lead_to_is_there(self):
        for here in (page(name, code) for name in (FRONT, *MANUALS) for code in LANGUAGES):
            for place in places(here.read_text("utf8")):
                target, _, section = place.partition("#")
                if target.startswith(("https:", "http:")):
                    continue
                with self.subTest(page=here.name, leads_to=place):
                    there = here.parent / target if target else here
                    self.assertTrue(there.is_file())
                    if section:
                        self.assertIn(section, sections(there.read_text("utf8")))


if __name__ == "__main__":
    unittest.main()
