// Physical scene calibration. All imported and authored CAD keeps its existing
// local coordinates; one common parent transform converts the scene to metres.
export const AIRFRAME_LENGTH_M = 22.86;
export function sceneCalibration(modelAirframeLength){
  if(!Number.isFinite(modelAirframeLength)||modelAirframeLength<=0)throw new Error('Invalid airframe length for scene calibration');
  const metresPerUnit=AIRFRAME_LENGTH_M/modelAirframeLength;
  return {metresPerUnit,airframeLengthM:AIRFRAME_LENGTH_M,
    length:value=>value*metresPerUnit,area:value=>value*metresPerUnit*metresPerUnit};
}
