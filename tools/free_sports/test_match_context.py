import unittest
from unittest.mock import patch
from match_context import summarize

class ContextTests(unittest.TestCase):
    def setUp(self):
        self.data={'header':{'id':'7','competitions':[{'date':'2099-01-01T15:30Z','venue':{'latitude':45,'longitude':10}}]},
                   'injuries':[{'injuries':[{'athlete':{'displayName':'P'},'status':'Questionable'}]}],
                   'rosters':[{'roster':[{'athlete':{'displayName':'A'},'starter':True},{'athlete':{'displayName':'B'},'starter':False}]}]}
    @patch('match_context.read')
    def test_hour(self,read):
        read.return_value={'hourly':{'time':['2099-01-01T15:00'],'temperature_2m':[12],'wind_speed_10m':[3],'precipitation_probability':[0]}}
        result=summarize(self.data,'7')
        self.assertEqual(result['weather'],[12,3,0])
        self.assertEqual(len(result['starters']),1)
        self.assertIn('Questionable',result['reports'][0])
    @patch('match_context.read',side_effect=OSError)
    def test_partial(self,read):
        self.assertIsNone(summarize(self.data,'7')['weather'])
        self.data['gameInfo']={'venue':{'indoor':True}}
        self.assertIsNone(summarize(self.data,'7',10,20)['weather'])
        self.assertEqual(read.call_count,1)
        with self.assertRaises(ValueError): summarize(self.data,'8')

    def test_prices(self):
        quote={'provider':{'name':'Test'},'homeTeamOdds':{'moneyLine':-130},
               'moneyline':{'away':{'close':{'odds':'+105'}}},'overUnder':5.5}
        self.data['pickcenter']=[quote,quote,None,{'provider':{'name':'Empty'}}]
        with patch('match_context.weather',return_value=None):
            prices=summarize(self.data,'7')['markets']
        self.assertEqual(len(prices),1)
        self.assertEqual((prices[0]['home'],prices[0]['away']),('-130','+105'))
        self.assertIsNone(prices[0]['draw'])
