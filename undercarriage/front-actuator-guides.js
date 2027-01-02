import * as THREE from '../wing-root/vendor/three.module.js';
import {createPoseRig,cleanPose} from './pose.js';
const radians=THREE.MathUtils.degToRad;
// Upper ends may travel along the main strut; lower pins and rigid rod lengths
// stay untouched. Find the nearest rail position reachable by the existing hinge.
export function createFrontActuatorGuides(report){
  const rig=createPoseRig(report),spec=id=>report.joints.find(j=>j.id===id),scale=report.frame.metresPerLocalUnit;
  function solve(values){
    const result={...values},measurements=[];rig.apply(values);
    const main=spec('F-R03'),mainNode=rig.nodes.get(main.id),matrix=mainNode.matrixWorld;
    const direction=new THREE.Vector3(...spec('F-R04').centerLocal).sub(new THREE.Vector3(...main.centerLocal)).normalize().transformDirection(matrix);
    for(const [lowerId,upperId] of [['F-R06','F-R07'],['F-R08','F-R09']]){
      const lower=spec(lowerId),upper=spec(upperId),node=rig.nodes.get(lowerId),parent=node.parent;
      const center=node.getWorldPosition(new THREE.Vector3()),q=parent.getWorldQuaternion(new THREE.Quaternion());
      const axis=new THREE.Vector3(...lower.manualControl.axis).normalize().applyQuaternion(q);
      const vector=new THREE.Vector3(...upper.centerLocal).sub(new THREE.Vector3(...lower.centerLocal)).applyQuaternion(q);
      const rail=new THREE.Vector3(...upper.centerLocal).sub(new THREE.Vector3(...main.centerLocal)).applyMatrix4(matrix);
      const relative=center.clone().sub(rail),original=(values[lowerId]??0)+(lower.manualControl.zeroOffset??0);
      const root=mainNode.getWorldPosition(new THREE.Vector3()),end=new THREE.Vector3(...spec('F-R04').centerLocal).sub(new THREE.Vector3(...main.centerLocal)).applyMatrix4(matrix);
      const railMin=root.clone().sub(rail).dot(direction),railMax=end.sub(rail).dot(direction);
      const offset=lower.manualControl.zeroOffset??0,min=lower.manualControl.min+offset,max=lower.manualControl.max+offset;
      function distance(angle){const endpoint=vector.clone().applyAxisAngle(axis,radians(angle)).add(relative),along=THREE.MathUtils.clamp(endpoint.dot(direction),railMin,railMax);return endpoint.addScaledVector(direction,-along).lengthSq();}
      const cost=angle=>distance(angle)+1e-5*(angle-original)**2;
      let best=original,bestError=cost(best);
      for(let offset=-60;offset<=60;offset+=5){const angle=THREE.MathUtils.clamp(original+offset,min,max),error=cost(angle);if(error<bestError){best=angle;bestError=error;}}
      let left=Math.max(min,best-5),right=Math.min(max,best+5);
      for(let i=0;i<32;i++){const a=left+(right-left)/3,b=right-(right-left)/3;if(cost(a)<cost(b))right=b;else left=a;}
      const angle=(left+right)/2;result[lowerId]=angle-(lower.manualControl.zeroOffset??0);
      const endpoint=vector.clone().applyAxisAngle(axis,radians(angle)).add(relative);
      measurements.push({joint:lowerId,railErrorM:Math.sqrt(distance(angle))*scale,travelM:endpoint.dot(direction)*scale});
    }
    return {values:cleanPose(report,result),measurements};
  }
  return {solve};
}
