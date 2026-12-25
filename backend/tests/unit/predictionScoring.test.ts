import { describe, it, expect } from 'vitest';
import { getBucketForRuns, scorePrediction } from '../../src/services/cricketEngine';

describe('prediction scoring unit tests', () => {
  it('maps over totals into correct buckets', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');
    expect(getBucketForRuns(24)).toBe('11+');
  });

  it('awards 10 points for exact bucket match', () => {
    expect(scorePrediction('0-5', 4)).toEqual({ actualBucket: '0-5', points: 10, outcome: 'exact' });
    expect(scorePrediction('6-10', 8)).toEqual({ actualBucket: '6-10', points: 10, outcome: 'exact' });
    expect(scorePrediction('11+', 15)).toEqual({ actualBucket: '11+', points: 10, outcome: 'exact' });
  });

  it('awards 3 points for adjacent bucket match', () => {
    expect(scorePrediction('0-5', 7)).toEqual({ actualBucket: '6-10', points: 3, outcome: 'adjacent' });
    expect(scorePrediction('6-10', 2)).toEqual({ actualBucket: '0-5', points: 3, outcome: 'adjacent' });
    expect(scorePrediction('6-10', 12)).toEqual({ actualBucket: '11+', points: 3, outcome: 'adjacent' });
    expect(scorePrediction('11+', 9)).toEqual({ actualBucket: '6-10', points: 3, outcome: 'adjacent' });
  });

  it('awards 0 points for non-adjacent miss', () => {
    expect(scorePrediction('0-5', 14)).toEqual({ actualBucket: '11+', points: 0, outcome: 'miss' });
    expect(scorePrediction('11+', 3)).toEqual({ actualBucket: '0-5', points: 0, outcome: 'miss' });
  });
});
