import unittest
from intelligence import analyze

class IntelligenceTests(unittest.TestCase):
    def test_counts(self):
        result=analyze([1,2,3,4,5],3)["windows"]["5"]
        self.assertEqual((result["over"],result["under"],result["pushes"]),(2,2,1))
        self.assertEqual(result["mean"],3)
        self.assertAlmostEqual(result["over_frequency"],0.4)
    def test_invalid(self):
        for values in ([],[float("nan")],[float("inf")]):
            with self.assertRaises(ValueError):
                analyze(values,3)
