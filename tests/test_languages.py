"""Exercise language selection and translation tables."""
import unittest
from unittest.mock import patch

import languages
from languages import APP_NAMES, LANGUAGES, TEXT, language, translate


class Spoken(unittest.TestCase):
    """The language the interface speaks: the one the user chose and, until there is one, the system's."""

    def on(self, *preferred):
        """A computer whose user prefers these languages, the first one most."""
        return patch.object(languages.system, "preferred_languages", return_value=list(preferred))

    def test_until_one_is_chosen_it_is_the_systems(self):
        for tag, ours in {"zh-Hans-CN": "zh-CN", "zh-Hans-US": "zh-CN", "zh-CN": "zh-CN", "de-AT": "de", "de": "de", "en-GB": "en"}.items():
            with self.subTest(tag), self.on(tag):
                self.assertEqual(language(None), ours)

    def test_chinese_is_written_in_the_characters_the_system_names(self):
        # macOS names the script. Windows names the place alone.
        for tag, ours in {"zh-Hant-TW": "zh-TW", "zh-Hant-HK": "zh-TW", "zh-Hant-US": "zh-TW", "zh-Hant": "zh-TW", "zh-TW": "zh-TW", "zh-HK": "zh-TW", "zh-MO": "zh-TW",
                          "zh-Hans-HK": "zh-CN", "zh-Hans-TW": "zh-CN", "zh-SG": "zh-CN", "zh": "zh-CN", "yue-Hant-HK": "zh-TW", "yue-Hans-CN": "zh-CN"}.items():
            with self.subTest(tag), self.on(tag):
                self.assertEqual(language(None), ours)

    def test_a_system_in_any_other_language_or_one_that_does_not_say_gets_english(self):
        for preferred in (["fr-FR"], ["ja-JP", "ko-KR"], ["den-CA"], [""], []):
            with self.subTest(preferred), self.on(*preferred):
                self.assertEqual(language(None), "en")

    def test_where_the_first_is_none_of_ours_the_next_one_counts(self):
        # So Apple promises it in System Settings, and so every other app does it.
        for preferred, ours in ((("fr-CH", "de-CH", "en-CH"), "de"), (("ja-JP", "zh-Hant-TW", "en-JP"), "zh-TW"), (("en-US", "zh-Hans-US"), "en")):
            with self.subTest(preferred), self.on(*preferred):
                self.assertEqual(language(None), ours)

    def test_a_chosen_one_stands_whatever_the_system_speaks(self):
        for chosen in LANGUAGES:
            for preferred in (["zh-Hans-CN"], ["de-AT"], ["en-GB"], ["fr-FR"], []):
                with self.subTest(chosen=chosen, preferred=preferred), self.on(*preferred) as asked:
                    self.assertEqual(language(chosen), chosen)
                    asked.assert_not_called()

    def test_what_is_none_of_ours_counts_as_no_choice(self):
        for invalid in ({}, [], 3, "fr", "zh-Hant", ""):
            with self.subTest(invalid), self.on("de-AT"):
                self.assertEqual(language(invalid), "de")


class Translations(unittest.TestCase):
    def test_every_text_is_there_in_every_language_with_its_values_in_place(self):
        # The table of the earlier panel, which speaks these three.
        for lang in APP_NAMES:
            for source in TEXT:
                value = translate(lang, source, app="GPT", n=7)
                self.assertTrue(value)
                if lang != "zh-CN":
                    self.assertNotRegex(value, r"[\u4e00-\u9fff]")
                if "{app}" in source:
                    self.assertIn("GPT", value)
                if "{n}" in source:
                    self.assertIn("7", value)


if __name__ == "__main__":
    unittest.main()
