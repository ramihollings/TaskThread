from pathlib import Path
from urllib.parse import urlparse
import unittest
import xml.etree.ElementTree as ET

ANDROID_NS = "{http://schemas.android.com/apk/res/android}"
APP_ROOT = Path(__file__).resolve().parents[3]


class AndroidNetworkSecurityConfigTests(unittest.TestCase):
    def setUp(self):
        self.main_manifest = ET.parse(
            APP_ROOT / "src/main/AndroidManifest.xml"
        ).getroot()
        self.debug_manifest = ET.parse(
            APP_ROOT / "src/debug/AndroidManifest.xml"
        ).getroot()
        self.nsc = ET.parse(
            APP_ROOT / "src/main/res/xml/network_security_config.xml"
        ).getroot()

    def test_main_manifest_uses_network_security_config_without_cleartext_override(self):
        app = self.main_manifest.find("application")
        self.assertIsNotNone(app)
        self.assertEqual(
            app.get(f"{ANDROID_NS}networkSecurityConfig"),
            "@xml/network_security_config",
        )
        self.assertNotEqual(app.get(f"{ANDROID_NS}usesCleartextTraffic"), "true")

    def test_debug_manifest_keeps_cleartext_override_for_metro(self):
        app = self.debug_manifest.find("application")
        self.assertIsNotNone(app)
        self.assertEqual(app.get(f"{ANDROID_NS}usesCleartextTraffic"), "true")

    def test_base_config_blocks_cleartext_and_scopes_local_domains(self):
        base_configs = self.nsc.findall("base-config")
        self.assertEqual(len(base_configs), 1)
        self.assertEqual(base_configs[0].get("cleartextTrafficPermitted"), "false")

        cleartext_domains = {}
        for dc in self.nsc.findall("domain-config"):
            if dc.get("cleartextTrafficPermitted") == "true":
                for domain in dc.findall("domain"):
                    cleartext_domains[(domain.text or "").strip().lower()] = (
                        domain.get("includeSubdomains") == "true"
                    )

        self.assertEqual(
            cleartext_domains,
            {
                "localhost": True,
                "127.0.0.1": False,
                "10.0.2.2": False,
                "local": True,
            },
        )

        def is_url_permitted(raw_url: str) -> bool:
            parsed = urlparse(raw_url)
            if parsed.scheme == "https":
                return True
            if parsed.scheme != "http" or not parsed.hostname:
                return False
            host = parsed.hostname.lower()
            for domain, include_subdomains in cleartext_domains.items():
                if host == domain or (
                    include_subdomains and host.endswith(f".{domain}")
                ):
                    return True
            return base_configs[0].get("cleartextTrafficPermitted") == "true"

        self.assertFalse(is_url_permitted("http://example.com"))
        self.assertFalse(is_url_permitted("http://api.openai.com/v1/models"))
        self.assertTrue(is_url_permitted("http://localhost"))
        self.assertTrue(is_url_permitted("http://127.0.0.1:1234"))
        self.assertTrue(is_url_permitted("http://10.0.2.2:1234"))
        self.assertTrue(is_url_permitted("http://ollama.local:11434"))
        self.assertTrue(is_url_permitted("https://example.com"))


if __name__ == "__main__":
    unittest.main()
