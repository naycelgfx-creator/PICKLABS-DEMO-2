import json
import unittest
from unittest.mock import patch, MagicMock
from local_ai import analyze

class LocalAITests(unittest.TestCase):
    @patch("local_ai.urlopen")
    def test_local_request(self, mock_open):
        response = MagicMock()
        response.read.return_value = json.dumps({"message":{"content":"Sample analysis"}}).encode()
        mock_open.return_value.__enter__.return_value = response
        self.assertEqual(analyze("Summarize", {"games": 5}), "Sample analysis")
        request = mock_open.call_args.args[0]
        self.assertEqual(request.full_url, "http://127.0.0.1:11434/api/chat")
        payload = json.loads(request.data)
        self.assertFalse(payload["stream"])
        self.assertEqual(json.loads(payload["messages"][1]["content"])["statistics"], {"games":5})

    @patch("local_ai.urlopen", side_effect=TimeoutError)
    def test_timeout(self, mock_open):
        with self.assertRaises(TimeoutError):
            analyze("Summarize", {})

if __name__ == "__main__":
    unittest.main()
