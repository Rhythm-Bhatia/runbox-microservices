import backtrader as bt
import yfinance as yf

class SMACross(bt.Strategy):
    def __init__(self):
        sma_fast = bt.ind.SMA(period=10)
        sma_slow = bt.ind.SMA(period=20)
        self.crossover = bt.ind.CrossOver(sma_fast, sma_slow)
    def next(self):
        pass

cerebro = bt.Cerebro()
df = yf.Ticker('AAPL').history(start='2023-01-01', end='2024-01-01')
df.index = df.index.tz_localize(None)
data = bt.feeds.PandasData(dataname=df)
cerebro.adddata(data)
cerebro.addstrategy(SMACross)

cerebro.addanalyzer(bt.analyzers.SharpeRatio, _name='_rb_sharpe', riskfreerate=0.0)
cerebro.addanalyzer(bt.analyzers.DrawDown, _name='_rb_drawdown')
cerebro.addanalyzer(bt.analyzers.TradeAnalyzer, _name='_rb_trades')

results = cerebro.run()
strat = results[0]

print("Trying sharpe")
try:
    print(strat.analyzers._rb_sharpe.get_analysis())
except Exception as e:
    import traceback
    traceback.print_exc()

print("Trying drawdown")
try:
    print(strat.analyzers._rb_drawdown.get_analysis())
except Exception as e:
    import traceback
    traceback.print_exc()

print("Trying trades")
try:
    print(strat.analyzers._rb_trades.get_analysis())
except Exception as e:
    import traceback
    traceback.print_exc()
