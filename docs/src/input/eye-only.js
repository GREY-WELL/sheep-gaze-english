import {WebGazerInput} from './webgazer.js?v=blink-fix-20261208';
import {WebGazerCalibrator} from '../calibration/webgazer-calibrator.js?v=blink-fix-20261208';
export class Input extends WebGazerInput {
  constructor(onSample,onStatus){super(onSample,onStatus,{measureHead:false});}
}
export class Calibrator extends WebGazerCalibrator {
  async begin(input,area,threshold,strength){return super.begin(input,area,threshold,strength,false);}
  compensateHead(sample){return sample;}
}
