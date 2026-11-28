import {WebGazerInput} from './webgazer.js?v=local-look-20261128';
import {WebGazerCalibrator} from '../calibration/webgazer-calibrator.js?v=local-look-20261128';
export class Input extends WebGazerInput {
  constructor(onSample,onStatus){super(onSample,onStatus,{measureHead:false});}
}
export class Calibrator extends WebGazerCalibrator {
  async begin(input,area,threshold,strength){return super.begin(input,area,threshold,strength,false);}
  compensateHead(sample){return sample;}
}
