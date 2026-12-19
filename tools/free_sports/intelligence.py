"""Descriptive research only; historical frequency is not a forecast."""
import math
import statistics

def analyze(values, line):
    if not 1 <= len(values) <= 10000:
        raise ValueError("Provide 1 to 10000 observations")
    if not math.isfinite(line) or any(not math.isfinite(v) for v in values):
        raise ValueError("Nonfinite observation")
    windows = {}
    for n in (5,10,20,len(values)):
        sample=values[-n:]
        count=len(sample)
        over=sum(v>line for v in sample)
        under=sum(v<line for v in sample)
        pushes=count-over-under
        p=over/count
        z=1.96
        denominator=1+z*z/count
        center=(p+z*z/(2*count))/denominator
        margin=z*math.sqrt(p*(1-p)/count+z*z/(4*count*count))/denominator
        windows[str(n)]={"count":count,"mean":statistics.mean(sample),"median":statistics.median(sample),"stddev":statistics.stdev(sample) if count>1 else None,"over":over,"under":under,"pushes":pushes,"over_frequency":p,"wilson_95":[max(0,center-margin),min(1,center+margin)]}
    return {"line":line,"windows":windows,"historical_only":True,"note":"Oldest to newest observations. Intervals assume independent observations; sports results may violate that assumption. Not a predicted probability."}
