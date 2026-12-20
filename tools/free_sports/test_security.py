import unittest
from fastapi.testclient import TestClient
from local_service import app

class SecurityTests(unittest.TestCase):
    def test_nonlocal_host(self):
        with TestClient(app) as client:
            self.assertEqual(client.get("/health",headers={"Host":"external.example"}).status_code,400)
    def test_nonlocal_origin(self):
        with TestClient(app) as client:
            self.assertEqual(client.get("/health",headers={"Origin":"https://external.example"}).status_code,403)
    def test_local_origin(self):
        with TestClient(app) as client:
            response=client.get("/health",headers={"Origin":"http://localhost:5173"})
            self.assertEqual(response.status_code,200)
            self.assertEqual(response.headers["cache-control"],"no-store")
