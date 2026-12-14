importScripts('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');

// ===== AST (GS2D + ASTC 6x6 LDR) engine =====
const AST = (() => {
const ASTC_WU=[[0, 64], [0, 32, 64], [0, 21, 43, 64], [0, 16, 32, 48, 64], [0, 64, 12, 52, 25, 39], [0, 9, 18, 27, 37, 46, 55, 64], [0, 64, 7, 57, 14, 50, 21, 43, 28, 36], [0, 64, 17, 47, 5, 59, 23, 41, 11, 53, 28, 36], [0, 4, 8, 12, 17, 21, 25, 29, 35, 39, 43, 47, 52, 56, 60, 64], [0, 64, 16, 48, 3, 61, 19, 45, 6, 58, 23, 41, 9, 55, 26, 38, 13, 51, 29, 35], [0, 64, 8, 56, 16, 48, 24, 40, 2, 62, 11, 53, 19, 45, 27, 37, 5, 59, 13, 51, 22, 42, 30, 34], [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64]],ASTC_CU=[[0, 255, 51, 204, 102, 153], [0, 36, 73, 109, 146, 182, 219, 255], [0, 255, 28, 227, 56, 199, 84, 171, 113, 142], [0, 255, 69, 186, 23, 232, 92, 163, 46, 209, 116, 139], [0, 17, 34, 51, 68, 85, 102, 119, 136, 153, 170, 187, 204, 221, 238, 255], [0, 255, 67, 188, 13, 242, 80, 175, 27, 228, 94, 161, 40, 215, 107, 148, 54, 201, 121, 134], [0, 255, 33, 222, 66, 189, 99, 156, 11, 244, 44, 211, 77, 178, 110, 145, 22, 233, 55, 200, 88, 167, 121, 134], [0, 8, 16, 24, 33, 41, 49, 57, 66, 74, 82, 90, 99, 107, 115, 123, 132, 140, 148, 156, 165, 173, 181, 189, 198, 206, 214, 222, 231, 239, 247, 255], [0, 255, 32, 223, 65, 190, 97, 158, 6, 249, 39, 216, 71, 184, 104, 151, 13, 242, 45, 210, 78, 177, 110, 145, 19, 236, 52, 203, 84, 171, 117, 138, 26, 229, 58, 197, 91, 164, 123, 132], [0, 255, 16, 239, 32, 223, 48, 207, 65, 190, 81, 174, 97, 158, 113, 142, 5, 250, 21, 234, 38, 217, 54, 201, 70, 185, 86, 169, 103, 152, 119, 136, 11, 244, 27, 228, 43, 212, 59, 196, 76, 179, 92, 163, 108, 147, 124, 131], [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 65, 69, 73, 77, 81, 85, 89, 93, 97, 101, 105, 109, 113, 117, 121, 125, 130, 134, 138, 142, 146, 150, 154, 158, 162, 166, 170, 174, 178, 182, 186, 190, 195, 199, 203, 207, 211, 215, 219, 223, 227, 231, 235, 239, 243, 247, 251, 255], [0, 255, 16, 239, 32, 223, 48, 207, 64, 191, 80, 175, 96, 159, 112, 143, 3, 252, 19, 236, 35, 220, 51, 204, 67, 188, 83, 172, 100, 155, 116, 139, 6, 249, 22, 233, 38, 217, 54, 201, 71, 184, 87, 168, 103, 152, 119, 136, 9, 246, 25, 230, 42, 213, 58, 197, 74, 181, 90, 165, 106, 149, 122, 133, 13, 242, 29, 226, 45, 210, 61, 194, 77, 178, 93, 162, 109, 146, 125, 130], [0, 255, 8, 247, 16, 239, 24, 231, 32, 223, 40, 215, 48, 207, 56, 199, 64, 191, 72, 183, 80, 175, 88, 167, 96, 159, 104, 151, 112, 143, 120, 135, 2, 253, 10, 245, 18, 237, 26, 229, 35, 220, 43, 212, 51, 204, 59, 196, 67, 188, 75, 180, 83, 172, 91, 164, 99, 156, 107, 148, 115, 140, 123, 132, 5, 250, 13, 242, 21, 234, 29, 226, 37, 218, 45, 210, 53, 202, 61, 194, 70, 185, 78, 177, 86, 169, 94, 161, 102, 153, 110, 145, 118, 137, 126, 129], [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64, 66, 68, 70, 72, 74, 76, 78, 80, 82, 84, 86, 88, 90, 92, 94, 96, 98, 100, 102, 104, 106, 108, 110, 112, 114, 116, 118, 120, 122, 124, 126, 129, 131, 133, 135, 137, 139, 141, 143, 145, 147, 149, 151, 153, 155, 157, 159, 161, 163, 165, 167, 169, 171, 173, 175, 177, 179, 181, 183, 185, 187, 189, 191, 193, 195, 197, 199, 201, 203, 205, 207, 209, 211, 213, 215, 217, 219, 221, 223, 225, 227, 229, 231, 233, 235, 237, 239, 241, 243, 245, 247, 249, 251, 253, 255], [0, 255, 8, 247, 16, 239, 24, 231, 32, 223, 40, 215, 48, 207, 56, 199, 64, 191, 72, 183, 80, 175, 88, 167, 96, 159, 104, 151, 112, 143, 120, 135, 1, 254, 9, 246, 17, 238, 25, 230, 33, 222, 41, 214, 49, 206, 57, 198, 65, 190, 73, 182, 81, 174, 89, 166, 97, 158, 105, 150, 113, 142, 121, 134, 3, 252, 11, 244, 19, 236, 27, 228, 35, 220, 43, 212, 51, 204, 59, 196, 67, 188, 75, 180, 83, 172, 91, 164, 99, 156, 107, 148, 115, 140, 123, 132, 4, 251, 12, 243, 20, 235, 28, 227, 36, 219, 44, 211, 52, 203, 60, 195, 68, 187, 76, 179, 84, 171, 92, 163, 100, 155, 108, 147, 116, 139, 124, 131, 6, 249, 14, 241, 22, 233, 30, 225, 38, 217, 46, 209, 54, 201, 62, 193, 70, 185, 78, 177, 86, 169, 94, 161, 102, 153, 110, 145, 118, 137, 126, 129], [0, 255, 4, 251, 8, 247, 12, 243, 16, 239, 20, 235, 24, 231, 28, 227, 32, 223, 36, 219, 40, 215, 44, 211, 48, 207, 52, 203, 56, 199, 60, 195, 64, 191, 68, 187, 72, 183, 76, 179, 80, 175, 84, 171, 88, 167, 92, 163, 96, 159, 100, 155, 104, 151, 108, 147, 112, 143, 116, 139, 120, 135, 124, 131, 1, 254, 5, 250, 9, 246, 13, 242, 17, 238, 21, 234, 25, 230, 29, 226, 33, 222, 37, 218, 41, 214, 45, 210, 49, 206, 53, 202, 57, 198, 61, 194, 65, 190, 69, 186, 73, 182, 77, 178, 81, 174, 85, 170, 89, 166, 93, 162, 97, 158, 101, 154, 105, 150, 109, 146, 113, 142, 117, 138, 121, 134, 125, 130, 2, 253, 6, 249, 10, 245, 14, 241, 18, 237, 22, 233, 26, 229, 30, 225, 34, 221, 38, 217, 42, 213, 46, 209, 50, 205, 54, 201, 58, 197, 62, 193, 66, 189, 70, 185, 74, 181, 78, 177, 82, 173, 86, 169, 90, 165, 94, 161, 98, 157, 102, 153, 106, 149, 110, 145, 114, 141, 118, 137, 122, 133, 126, 129], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255]],ASTC_TRIT=[0,0,0,0,0,1,0,0,0,0,2,0,0,0,0,0,0,2,0,0,0,1,0,0,0,1,1,0,0,0,2,1,0,0,0,1,0,2,0,0,0,2,0,0,0,1,2,0,0,0,2,2,0,0,0,2,0,2,0,0,0,2,2,0,0,1,2,2,0,0,2,2,2,0,0,2,0,2,0,0,0,0,1,0,0,1,0,1,0,0,2,0,1,0,0,0,1,2,0,0,0,1,1,0,0,1,1,1,0,0,2,1,1,0,0,1,1,2,0,0,0,2,1,0,0,1,2,1,0,0,2,2,1,0,0,2,1,2,0,0,0,0,0,2,2,1,0,0,2,2,2,0,0,2,2,0,0,2,2,2,0,0,0,1,0,1,0,0,1,0,2,0,0,1,0,0,0,2,1,0,0,1,0,1,0,1,1,0,1,0,2,1,0,1,0,1,0,2,1,0,0,2,0,1,0,1,2,0,1,0,2,2,0,1,0,2,0,2,1,0,0,2,2,1,0,1,2,2,1,0,2,2,2,1,0,2,0,2,1,0,0,0,1,1,0,1,0,1,1,0,2,0,1,1,0,0,1,2,1,0,0,1,1,1,0,1,1,1,1,0,2,1,1,1,0,1,1,2,1,0,0,2,1,1,0,1,2,1,1,0,2,2,1,1,0,2,1,2,1,0,0,1,0,2,2,1,1,0,2,2,2,1,0,2,2,1,0,2,2,2,0,0,0,2,0,1,0,0,2,0,2,0,0,2,0,0,0,2,2,0,0,1,0,2,0,1,1,0,2,0,2,1,0,2,0,1,0,2,2,0,0,2,0,2,0,1,2,0,2,0,2,2,0,2,0,2,0,2,2,0,0,2,2,2,0,1,2,2,2,0,2,2,2,2,0,2,0,2,2,0,0,0,1,2,0,1,0,1,2,0,2,0,1,2,0,0,1,2,2,0,0,1,1,2,0,1,1,1,2,0,2,1,1,2,0,1,1,2,2,0,0,2,1,2,0,1,2,1,2,0,2,2,1,2,0,2,1,2,2,0,0,2,0,2,2,1,2,0,2,2,2,2,0,2,2,2,0,2,2,2,0,0,0,0,2,1,0,0,0,2,2,0,0,0,2,0,0,2,0,2,0,1,0,0,2,1,1,0,0,2,2,1,0,0,2,1,0,2,0,2,0,2,0,0,2,1,2,0,0,2,2,2,0,0,2,2,0,2,0,2,0,2,2,0,2,1,2,2,0,2,2,2,2,0,2,2,0,2,0,2,0,0,1,0,2,1,0,1,0,2,2,0,1,0,2,0,1,2,0,2,0,1,1,0,2,1,1,1,0,2,2,1,1,0,2,1,1,2,0,2,0,2,1,0,2,1,2,1,0,2,2,2,1,0,2,2,1,2,0,2,0,2,2,2,2,1,2,2,2,2,2,2,2,2,2,2,0,2,2,2,0,0,0,0,1,1,0,0,0,1,2,0,0,0,1,0,0,2,0,1,0,1,0,0,1,1,1,0,0,1,2,1,0,0,1,1,0,2,0,1,0,2,0,0,1,1,2,0,0,1,2,2,0,0,1,2,0,2,0,1,0,2,2,0,1,1,2,2,0,1,2,2,2,0,1,2,0,2,0,1,0,0,1,0,1,1,0,1,0,1,2,0,1,0,1,0,1,2,0,1,0,1,1,0,1,1,1,1,0,1,2,1,1,0,1,1,1,2,0,1,0,2,1,0,1,1,2,1,0,1,2,2,1,0,1,2,1,2,0,1,0,0,1,2,2,1,0,1,2,2,2,0,1,2,2,0,1,2,2,2,0,0,0,1,1,1,0,0,1,1,2,0,0,1,1,0,0,2,1,1,0,1,0,1,1,1,1,0,1,1,2,1,0,1,1,1,0,2,1,1,0,2,0,1,1,1,2,0,1,1,2,2,0,1,1,2,0,2,1,1,0,2,2,1,1,1,2,2,1,1,2,2,2,1,1,2,0,2,1,1,0,0,1,1,1,1,0,1,1,1,2,0,1,1,1,0,1,2,1,1,0,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,2,1,1,0,2,1,1,1,1,2,1,1,1,2,2,1,1,1,2,1,2,1,1,0,1,1,2,2,1,1,1,2,2,2,1,1,2,2,1,1,2,2,2,0,0,0,2,1,1,0,0,2,1,2,0,0,2,1,0,0,2,2,1,0,1,0,2,1,1,1,0,2,1,2,1,0,2,1,1,0,2,2,1,0,2,0,2,1,1,2,0,2,1,2,2,0,2,1,2,0,2,2,1,0,2,2,2,1,1,2,2,2,1,2,2,2,2,1,2,0,2,2,1,0,0,1,2,1,1,0,1,2,1,2,0,1,2,1,0,1,2,2,1,0,1,1,2,1,1,1,1,2,1,2,1,1,2,1,1,1,2,2,1,0,2,1,2,1,1,2,1,2,1,2,2,1,2,1,2,1,2,2,1,0,2,1,2,2,1,2,1,2,2,2,2,1,2,2,2,1,2,2,2,0,0,0,1,2,1,0,0,1,2,2,0,0,1,2,0,0,2,1,2,0,1,0,1,2,1,1,0,1,2,2,1,0,1,2,1,0,2,1,2,0,2,0,1,2,1,2,0,1,2,2,2,0,1,2,2,0,2,1,2,0,2,2,1,2,1,2,2,1,2,2,2,2,1,2,2,0,2,1,2,0,0,1,1,2,1,0,1,1,2,2,0,1,1,2,0,1,2,1,2,0,1,1,1,2,1,1,1,1,2,2,1,1,1,2,1,1,2,1,2,0,2,1,1,2,1,2,1,1,2,2,2,1,1,2,2,1,2,1,2,0,2,2,2,2,1,2,2,2,2,2,2,2,2,2,2,1,2,2,2],ASTC_QUINT=[0,0,0,1,0,0,2,0,0,3,0,0,4,0,0,0,4,0,4,4,0,4,4,4,0,1,0,1,1,0,2,1,0,3,1,0,4,1,0,1,4,0,4,4,1,4,4,4,0,2,0,1,2,0,2,2,0,3,2,0,4,2,0,2,4,0,4,4,2,4,4,4,0,3,0,1,3,0,2,3,0,3,3,0,4,3,0,3,4,0,4,4,3,4,4,4,0,0,1,1,0,1,2,0,1,3,0,1,4,0,1,0,4,1,4,0,4,0,4,4,0,1,1,1,1,1,2,1,1,3,1,1,4,1,1,1,4,1,4,1,4,1,4,4,0,2,1,1,2,1,2,2,1,3,2,1,4,2,1,2,4,1,4,2,4,2,4,4,0,3,1,1,3,1,2,3,1,3,3,1,4,3,1,3,4,1,4,3,4,3,4,4,0,0,2,1,0,2,2,0,2,3,0,2,4,0,2,0,4,2,2,0,4,3,0,4,0,1,2,1,1,2,2,1,2,3,1,2,4,1,2,1,4,2,2,1,4,3,1,4,0,2,2,1,2,2,2,2,2,3,2,2,4,2,2,2,4,2,2,2,4,3,2,4,0,3,2,1,3,2,2,3,2,3,3,2,4,3,2,3,4,2,2,3,4,3,3,4,0,0,3,1,0,3,2,0,3,3,0,3,4,0,3,0,4,3,0,0,4,1,0,4,0,1,3,1,1,3,2,1,3,3,1,3,4,1,3,1,4,3,0,1,4,1,1,4,0,2,3,1,2,3,2,2,3,3,2,3,4,2,3,2,4,3,0,2,4,1,2,4,0,3,3,1,3,3,2,3,3,3,3,3,4,3,3,3,4,3,0,3,4,1,3,4];
const CU20=ASTC_CU[5], Q20=new Uint8Array(256), QINV=new Map();
for(let x=0;x<256;x++){let bi=0,bd=1e9;for(let v=0;v<20;v++){const d=Math.abs(CU20[v]-x);if(d<bd){bd=d;bi=v}}Q20[x]=bi}
for(let q=0;q<128;q++){const k=ASTC_QUINT[q*3]+5*ASTC_QUINT[q*3+1]+25*ASTC_QUINT[q*3+2];if(!QINV.has(k))QINV.set(k,q)}
function putQuint20(buf,pos,vals){ const QB=[3,2,2]; for(let g=0;g<vals.length;g+=3){ const k=Math.min(3,vals.length-g); const D=[0,0,0]; for(let i=0;i<k;i++)D[i]=vals[g+i]>>2;
  const Q=QINV.get(D[0]+5*D[1]+25*D[2]); let sh=0; for(let i=0;i<k;i++){ putBits(buf,pos,vals[g+i]&3,2); pos+=2; putBits(buf,pos,(Q>>sh)&((1<<QB[i])-1),QB[i]); pos+=QB[i]; sh+=QB[i]; } } return pos; }
const BW = 6, UW = [0,9,18,27,37,46,55,64];
const GX = 5, GY = 5, NW = 25;
const inf = [];
(function(){
  const Ds = ((1024 + 3) / 5) | 0;
  for (let t = 0; t < 6; t++) for (let s = 0; s < 6; s++) {
    const gs = ((Ds*s*(GX-1) + 32) >> 6), gt = ((Ds*t*(GY-1) + 32) >> 6);
    const js = gs >> 4, fs = gs & 15, jt = gt >> 4, ft = gt & 15;
    const v0 = js + jt*GX;
    inf.push([v0, v0+1, v0+GX, v0+GX+1, (16-fs)*(16-ft), fs*(16-ft), (16-fs)*ft, fs*ft]);
  }
})();
const PINV = (function(){
  const M = new Float64Array(36*NW);
  inf.forEach((r,i)=>{ M[i*NW+r[0]]+=r[4]/256; M[i*NW+r[1]]+=r[5]/256; M[i*NW+r[2]]+=r[6]/256; M[i*NW+r[3]]+=r[7]/256; });
  const A = new Float64Array(NW*NW*2);
  const W2 = NW*2;
  for (let a=0;a<NW;a++) for (let b=0;b<NW;b++){ let s=0; for(let i=0;i<36;i++) s+=M[i*NW+a]*M[i*NW+b]; A[a*W2+b]=s+(a===b?1e-6:0); }
  for (let a=0;a<NW;a++) A[a*W2+NW+a]=1;
  for (let c=0;c<NW;c++){ let p=c; for(let r=c+1;r<NW;r++) if(Math.abs(A[r*W2+c])>Math.abs(A[p*W2+c])) p=r;
    if(p!==c) for(let k=0;k<W2;k++){const t=A[c*W2+k];A[c*W2+k]=A[p*W2+k];A[p*W2+k]=t;}
    const d=A[c*W2+c]; for(let k=0;k<W2;k++) A[c*W2+k]/=d;
    for(let r=0;r<NW;r++) if(r!==c){const f=A[r*W2+c]; if(f) for(let k=0;k<W2;k++) A[r*W2+k]-=f*A[c*W2+k];} }
  const P = new Float64Array(NW*36);
  for (let a=0;a<NW;a++) for(let i=0;i<36;i++){ let s=0; for(let b=0;b<NW;b++) s+=A[a*W2+NW+b]*M[i*NW+b]; P[a*36+i]=s; }
  return P;
})();

function putBits(buf, pos, val, n){ for(let i=0;i<n;i++){ if((val>>i)&1) buf[(pos+i)>>3] |= 1<<((pos+i)&7); } }

const T=new Float64Array(36), G=new Float64Array(NW), wq=new Uint8Array(NW), wu=new Float64Array(36);
function encodeBlock(px, out, o){
  let mn=[255,255,255,255], mx=[0,0,0,0], alpha=false;
  for(let i=0;i<36;i++) for(let c=0;c<4;c++){ const v=px[i*4+c]; if(v<mn[c])mn[c]=v; if(v>mx[c])mx[c]=v; }
  if (mn[0]===mx[0]&&mn[1]===mx[1]&&mn[2]===mx[2]&&mn[3]===mx[3]) {
    out.fill(0,o,o+16); out[o]=0xFC; out[o+1]=0xFD; for(let i=2;i<8;i++) out[o+i]=0xFF;
    for(let c=0;c<4;c++){ const v=mn[c]*257; out[o+8+c*2]=v&255; out[o+9+c*2]=v>>8; } return;
  }
  alpha = mn[3] < 255;
  const nc = alpha?4:3, cb = alpha?4:6, cmax=(1<<cb)-1;
  const unq = v => alpha ? CU20[v] : ((v<<2)|(v>>4));
  const qnt = x => { if(alpha) return Q20[Math.max(0,Math.min(255,Math.round(x)))]; let q = Math.round(x*63/255); return q<0?0:q>cmax?cmax:q; };
  const mean=[0,0,0,0]; for(let i=0;i<36;i++) for(let c=0;c<nc;c++) mean[c]+=px[i*4+c]/36;
  const cov=new Float64Array(16);
  for(let i=0;i<36;i++){ for(let a=0;a<nc;a++){ const da=px[i*4+a]-mean[a]; for(let b=0;b<nc;b++) cov[a*4+b]+=da*(px[i*4+b]-mean[b]); } }
  let ax=[0,0,0,0]; for(let c=0;c<nc;c++) ax[c]=mx[c]-mn[c]+0.01;
  for(let it=0;it<6;it++){ const n=[0,0,0,0]; for(let a=0;a<nc;a++){ let s=0; for(let b=0;b<nc;b++) s+=cov[a*4+b]*ax[b]; n[a]=s; }
    let l=Math.hypot(n[0],n[1],n[2],n[3])||1; for(let c=0;c<4;c++) ax[c]=n[c]/l; }
  let tmin=1e9,tmax=-1e9;
  for(let i=0;i<36;i++){ let t=0; for(let c=0;c<nc;c++) t+=(px[i*4+c]-mean[c])*ax[c]; if(t<tmin)tmin=t; if(t>tmax)tmax=t; }
  let e0=[0,0,0,255], e1=[0,0,0,255];
  for(let c=0;c<nc;c++){ e0[c]=Math.min(255,Math.max(0,mean[c]+ax[c]*tmin)); e1[c]=Math.min(255,Math.max(0,mean[c]+ax[c]*tmax)); }
  let best=null, bestErr=1e30;
  for(let iter=0;iter<3;iter++){
    let q0=[],q1=[],u0=[],u1=[];
    for(let c=0;c<nc;c++){ q0[c]=qnt(e0[c]); q1[c]=qnt(e1[c]); u0[c]=unq(q0[c]); u1[c]=unq(q1[c]); }
    if(u1[0]+u1[1]+u1[2] < u0[0]+u0[1]+u0[2]){ [q0,q1]=[q1,q0]; [u0,u1]=[u1,u0]; }
    let dd=0; const d=[0,0,0,0]; for(let c=0;c<nc;c++){ d[c]=u1[c]-u0[c]; dd+=d[c]*d[c]; }
    for(let i=0;i<36;i++){ let t=0; if(dd>0){ for(let c=0;c<nc;c++) t+=(px[i*4+c]-u0[c])*d[c]; t/=dd; } T[i]=t<0?0:t>1?1:t; }
    for(let g=0;g<NW;g++){ let s=0; for(let i=0;i<36;i++) s+=PINV[g*36+i]*T[i]; s=s<0?0:s>1?1:s; const x=s*64; let bi=0,bd=1e9; for(let k=0;k<8;k++){const dk=Math.abs(UW[k]-x); if(dk<bd){bd=dk;bi=k;}} wq[g]=bi; }
    let err=0;
    for(let i=0;i<36;i++){ const r=inf[i]; wu[i]=(r[4]*UW[wq[r[0]]]+r[5]*UW[wq[r[1]]]+r[6]*UW[wq[r[2]]]+r[7]*UW[wq[r[3]]]+128)>>8;
      for(let c=0;c<nc;c++){ const v=(u0[c]*(64-wu[i])+u1[c]*wu[i])/64 - px[i*4+c]; err+=v*v; } }
    if(err<bestErr){ bestErr=err; best={q0,q1,w:Uint8Array.from(wq)}; }
    for(let c=0;c<nc;c++){ let a11=0,a12=0,a22=0,b1=0,b2=0;
      for(let i=0;i<36;i++){ const w=wu[i]/64, v=1-w, x=px[i*4+c]; a11+=v*v;a12+=v*w;a22+=w*w;b1+=v*x;b2+=w*x; }
      const det=a11*a22-a12*a12; if(Math.abs(det)>1e-6){ e0[c]=Math.min(255,Math.max(0,(a22*b1-a12*b2)/det)); e1[c]=Math.min(255,Math.max(0,(a11*b2-a12*b1)/det)); } }
  }
  out.fill(0,o,o+16);
  const blk=new Uint8Array(16);
  putBits(blk,0,0xF3,11);
  putBits(blk,13,alpha?12:8,4);
  let pos=17;
  if(alpha){ const vs=[]; for(let c=0;c<4;c++) vs.push(best.q0[c],best.q1[c]); putQuint20(blk,pos,vs); }
  else for(let c=0;c<nc;c++){ putBits(blk,pos,best.q0[c],cb); pos+=cb; putBits(blk,pos,best.q1[c],cb); pos+=cb; }
  for(let g=0;g<NW;g++) for(let b=0;b<3;b++) if((best.w[g]>>b)&1){ const bit=127-(g*3+b); blk[bit>>3]|=1<<(bit&7); }
  out.set(blk,o);
}
function compress(rgba,w,h){
  const bx=Math.ceil(w/6), by=Math.ceil(h/6), out=new Uint8Array(bx*by*16), px=new Float64Array(144);
  for(let y=0;y<by;y++) for(let x=0;x<bx;x++){
    for(let j=0;j<6;j++){ const yy=Math.min(h-1,y*6+j); for(let i=0;i<6;i++){ const xx=Math.min(w-1,x*6+i); const s=(yy*w+xx)*4, d=(j*6+i)*4;
      px[d]=rgba[s];px[d+1]=rgba[s+1];px[d+2]=rgba[s+2];px[d+3]=rgba[s+3]; } }
    encodeBlock(px,out,(y*bx+x)*16);
  }
  return out;
}
function areaResize(src,sw,sh,dw,dh){
  if(sw===dw&&sh===dh) return src;
  const dst=new Uint8ClampedArray(dw*dh*4), xs=sw/dw, ys=sh/dh;
  for(let y=0;y<dh;y++){ const y0=y*ys,y1=(y+1)*ys; for(let x=0;x<dw;x++){ const x0=x*xs,x1=(x+1)*xs;
    let r=0,g=0,b=0,a=0,ws=0;
    for(let yy=Math.floor(y0);yy<Math.min(sh,Math.ceil(y1));yy++){ const wy=Math.min(yy+1,y1)-Math.max(yy,y0);
      for(let xx=Math.floor(x0);xx<Math.min(sw,Math.ceil(x1));xx++){ const wx=Math.min(xx+1,x1)-Math.max(xx,x0), wgt=wx*wy, i=(yy*sw+xx)*4, al=src[i+3]*wgt;
        r+=src[i]*al;g+=src[i+1]*al;b+=src[i+2]*al;a+=al;ws+=wgt; } }
    const o=(y*dw+x)*4; if(a>0){ dst[o]=r/a;dst[o+1]=g/a;dst[o+2]=b/a; } dst[o+3]=ws?a/ws:0; } }
  return dst;
}
function flipV(p,w,h){ const o=new Uint8ClampedArray(p.length); for(let y=0;y<h;y++) o.set(p.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4); return o; }
function parseDDS(b){
  if(b.length<128) throw new Error('DDS incompleto');
  const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);
  const height=dv.getInt32(12,true), width=dv.getInt32(16,true), mips=Math.max(1,dv.getInt32(28,true));
  const cc=String.fromCharCode(b[84],b[85],b[86],b[87]); let fmt=0,arr=1,off=128,raw=0,dxgi=0;
  if(cc==='DX10'){ if(b.length<148) throw new Error('DDS DX10 incompleto'); dxgi=dv.getUint32(128,true); arr=Math.max(1,dv.getInt32(140,true)); off=148;
    fmt=(dxgi>=70&&dxgi<=72)?1:(dxgi>=73&&dxgi<=75)?2:(dxgi>=76&&dxgi<=78)?3:(dxgi===80||dxgi===81)?5:(dxgi===83||dxgi===84)?6:(dxgi>=97&&dxgi<=99)?4:0; if(dxgi===28||dxgi===87) raw=dxgi; }
  else if(cc==='DXT1')fmt=1; else if(cc==='DXT3')fmt=2; else if(cc==='DXT5')fmt=3;
  else if(dv.getUint32(88,true)===32 && (dv.getUint32(80,true)&0x40)) raw=dv.getUint32(92,true)===0xFF?87:28;
  if(!fmt&&!raw) throw new Error(cc==='DX10'?'formato DDS DX10 não suportado (DXGI_FORMAT='+dxgi+').':'formato DDS não suportado: '+cc);
  return {width,height,mips,fmt,arr,off,raw,dxgi,b};
}
function ddsLevel(d,w,h){ if(d.raw) return w*h*4; return Math.max(1,(w+3)>>2)*Math.max(1,(h+3)>>2)*((d.fmt===1||d.fmt===5)?8:16); }
function ddsDecode(d,layer){
  const {width:w,height:h,b}=d; let stride=0,mw=w,mh=h; for(let i=0;i<d.mips;i++){ stride+=ddsLevel(d,mw,mh); mw=Math.max(1,mw>>1); mh=Math.max(1,mh>>1); }
  let p=d.off+stride*layer; if(p+ddsLevel(d,w,h)>b.length) throw new Error('dados DDS truncados');
  const out=new Uint8ClampedArray(w*h*4);
  if(d.raw){ for(let i=0;i<w*h;i++){ const s=p+i*4; if(d.raw===87){out[i*4]=b[s+2];out[i*4+1]=b[s+1];out[i*4+2]=b[s];} else {out[i*4]=b[s];out[i*4+1]=b[s+1];out[i*4+2]=b[s+2];} out[i*4+3]=b[s+3]; } return out; }
  if(d.fmt===4){ for(let y=0;y<h;y+=4) for(let x=0;x<w;x+=4,p+=16) bc7Block(b,p,out,x,y,w,h); return out; }
  if(d.fmt===5||d.fmt===6){
    const signed=d.dxgi===81||d.dxgi===84;
    const decodeChannel=(off)=>{
      let a0=b[off],a1=b[off+1];
      if(signed){ a0=(a0<<24)>>24; a1=(a1<<24)>>24; }
      const cv=v=>signed?Math.max(0,Math.min(255,Math.round((Math.max(-127,v)+127)*255/254))):v;
      const tab=[a0,a1];
      if(a0>a1){ for(let i=2;i<8;i++) tab[i]=((8-i)*a0+(i-1)*a1)/7; }
      else { for(let i=2;i<6;i++) tab[i]=((6-i)*a0+(i-1)*a1)/5; tab[6]=signed?-127:0; tab[7]=signed?127:255; }
      let bits=0n; for(let i=0;i<6;i++) bits|=BigInt(b[off+2+i])<<BigInt(8*i);
      const values=new Uint8Array(16); for(let i=0;i<16;i++) values[i]=cv(tab[Number((bits>>BigInt(3*i))&7n)]);
      return values;
    };
    const bs=d.fmt===5?8:16;
    for(let y=0;y<h;y+=4) for(let x=0;x<w;x+=4,p+=bs){
      const r=decodeChannel(p), g=d.fmt===6?decodeChannel(p+8):null;
      for(let j=0;j<4;j++) for(let i=0;i<4;i++){
        if(x+i>=w||y+j>=h) continue;
        const k=j*4+i,o=((y+j)*w+x+i)*4;
        out[o]=r[k]; out[o+1]=g?g[k]:r[k]; out[o+2]=g?0:r[k]; out[o+3]=255;
      }
    }
    return out;
  }
  const e5=v=>((v*255+15)/31)|0, e6=v=>((v*255+31)/63)|0, u16=i=>b[i]|(b[i+1]<<8);
  const bs=d.fmt===1?8:16;
  for(let y=0;y<h;y+=4) for(let x=0;x<w;x+=4,p+=bs){
    const cp=d.fmt===1?p:p+8, c0=u16(cp), c1=u16(cp+2), col=[[e5(c0>>11&31),e6(c0>>5&63),e5(c0&31)],[e5(c1>>11&31),e6(c1>>5&63),e5(c1&31)]];
    const mix=(a,b2,m,n,dv)=>[0,1,2].map(k=>((a[k]*m+b2[k]*n)/dv)|0);
    if(d.fmt===1&&c0<=c1){ col[2]=mix(col[0],col[1],1,1,2); col[3]=[0,0,0]; } else { col[2]=mix(col[0],col[1],2,1,3); col[3]=mix(col[0],col[1],1,2,3); }
    const idx=(b[cp+4]|(b[cp+5]<<8)|(b[cp+6]<<16)|(b[cp+7]<<24))>>>0;
    const al=new Array(16).fill(255);
    if(d.fmt===2){ for(let i=0;i<16;i++) al[i]=((b[p+(i>>1)]>>((i&1)*4))&15)*17; }
    else if(d.fmt===3){ const a0=b[p],a1=b[p+1],t=[a0,a1]; if(a0>a1) for(let i=2;i<8;i++) t[i]=(((8-i)*a0+(i-1)*a1)/7)|0; else { for(let i=2;i<6;i++) t[i]=(((6-i)*a0+(i-1)*a1)/5)|0; t[6]=0;t[7]=255; }
      let bits=0n; for(let i=0;i<6;i++) bits|=BigInt(b[p+2+i])<<BigInt(8*i); for(let i=0;i<16;i++) al[i]=t[Number((bits>>BigInt(3*i))&7n)]; }
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){ if(x+i>=w||y+j>=h) continue; const k=j*4+i, c=col[(idx>>>(2*k))&3], o=((y+j)*w+x+i)*4; out[o]=c[0];out[o+1]=c[1];out[o+2]=c[2];out[o+3]=al[k]; }
  }
  return out;
}
const BC7P2="0011001100110011000100010001000101110111011101110001001100110111000000010001001100110111011111110001001101111111000000010011011100000000000100110011011111111111000000010111111100000000000101110001011111111111000000001111111100001111111111110000000000001111000010001110111101110001000000000000000010001110011100110001000000110001000000000000100011001110000000001000110001110011001100010011000100010000000010001000110001100110011001100011011001101100000101111110100000001111111100000111000110001110001110011001110001010101010101010000111100001111010110100101101000110011110011000011110000111100010101011010101001101001011010010101101010100101011100111100111000010011110010000011001001001100001110111101110001101001100101100011110011000011011001101001100100000110011000000100111001000000001001110010000000000010011100100000010011100100011011001001001100110110110010010110001110011100001110011100011001101100110010010110001100111001011111101000000100011000111001110000111100110011001100111111000000100010111011100100010001110111",BC7P3="0011001102212222000100112211222100002001221122110222002200110111000000001122112200110011002200220022002211111111001100112211221100000000111122220000111111112222000011112222222200120012001200120112011201120112012201220122012200110112112212220011200122002220000100110112112201110011200122000000112211221122002200220022111101110111022202220001000122212221000000110122012200001100221022100122012200110000001200121122222201101221122101100000011012211221002211021102002201100110200222220011012201220011000020002211222100000002112212220222002200120011001100120022022201200120012001200000111122220000012012012012012001202012120101200011220011220011001111222200001101010101222222220000000021212121002211220022112200220011002200110220122102201221010122222222010100002121212121210101010101012222022201110222011100021112000211120000211221122112022201110111022200021112111200020110011001102222000000002112211201100110222222220022001100110022002211221122002200000000000021120002000100020001022212220222122201012222222222220111201122012220";
const BC7M=[[3,4,0,0,4,0,1,0,3,0],[2,6,0,0,6,0,0,1,3,0],[3,6,0,0,5,0,0,0,2,0],[2,6,0,0,7,0,1,0,2,0],[1,0,2,1,5,6,0,0,2,3],[1,0,2,0,7,8,0,0,2,2],[1,0,0,0,7,7,1,0,4,0],[2,6,0,0,5,5,1,0,2,0]];
const BC7W=[null,null,[0,21,43,64],[0,9,18,27,37,46,55,64],[0,4,9,13,17,21,26,30,34,38,43,47,51,55,60,64]];
function bc7Block(b,p,out,x0,y0,w,h){
  let pos=0; const rd=n=>{let v=0;for(let i=0;i<n;i++,pos++) v|=((b[p+(pos>>3)]>>(pos&7))&1)<<i; return v;};
  let mode=0; while(mode<8&&!((b[p]>>mode)&1)) mode++;
  const px=new Uint8Array(64); if(mode>7){ for(let i=0;i<16;i++)px[i*4+3]=0; }
  else{ pos=mode+1; const [ns,pb,rb,isb,cb,ab,epb,spb,ib,ib2]=BC7M[mode];
  const part=rd(pb),rot=rd(rb),isel=rd(isb);
  const ep=[]; for(let s=0;s<ns*2;s++) ep.push([0,0,0,255]);
  for(let c=0;c<3;c++) for(let s=0;s<ns*2;s++) ep[s][c]=rd(cb);
  if(ab) for(let s=0;s<ns*2;s++) ep[s][3]=rd(ab);
  const pbits=[]; if(epb) for(let s=0;s<ns*2;s++) pbits.push(rd(1)); else if(spb) for(let s=0;s<ns;s++){const v=rd(1);pbits.push(v,v);}
  const hp=pbits.length>0;
  for(let s=0;s<ns*2;s++) for(let c=0;c<4;c++){ let nb=c<3?cb:ab; if(c===3&&!ab) continue; let v=ep[s][c]; if(hp){v=(v<<1)|pbits[s];nb++;} ep[s][c]=(v<<(8-nb))|(v>>(2*nb-8)); }
  const pt=(i)=> ns===1?0:ns===2?+BC7P2[part*16+i]:+BC7P3[part*16+i];
  const anchor=[0,0,0]; if(ns>1){
    for(let s=1;s<ns;s++) anchor[s]=BC7ANC[ns===2?0:1][part*2+s-1]; }
  const rdIdx=(nbits)=>{ const r=[]; for(let i=0;i<16;i++){ const isA=(i===anchor[0]||i===anchor[1]&&ns>1||i===anchor[2]&&ns>2)&&(ns===1?i===0:true); r.push(rd(isA?nbits-1:nbits)); } return r; };
  const I1=rdIdx(ib), I2=ib2?rdIdx(ib2):null;
  for(let i=0;i<16;i++){ const s=pt(i), e0=ep[s*2], e1=ep[s*2+1]; const o=[0,0,0,255];
    const wc=BC7W[(mode===4&&isel)?ib2:ib], wa=BC7W[ib2?(isel?ib:ib2):ib];
    const ic=(mode===4&&isel)?I2[i]:I1[i], ia=I2?(isel?I1[i]:I2[i]):I1[i];
    for(let c=0;c<3;c++) o[c]=(e0[c]*(64-wc[ic])+e1[c]*wc[ic]+32)>>6;
    o[3]=ab?((e0[3]*(64-wa[ia])+e1[3]*wa[ia]+32)>>6):255;
    if(rot){ const t=o[3]; o[3]=o[rot-1]; o[rot-1]=t; }
    px.set(o,i*4); } }
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){ if(x0+i>=w||y0+j>=h) continue; const o=((y0+j)*w+x0+i)*4; out.set(px.subarray((j*4+i)*4,(j*4+i)*4+4),o); }
}
const BC7ANC=[[15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 2, 0, 8, 0, 2, 0, 2, 0, 8, 0, 8, 0, 15, 0, 2, 0, 8, 0, 2, 0, 2, 0, 8, 0, 8, 0, 2, 0, 2, 0, 15, 0, 15, 0, 6, 0, 8, 0, 2, 0, 8, 0, 15, 0, 15, 0, 2, 0, 8, 0, 2, 0, 2, 0, 2, 0, 15, 0, 15, 0, 6, 0, 6, 0, 2, 0, 6, 0, 8, 0, 15, 0, 15, 0, 2, 0, 2, 0, 15, 0, 15, 0, 15, 0, 15, 0, 15, 0, 2, 0, 2, 0, 15, 0],[3, 15, 3, 8, 15, 8, 15, 3, 8, 15, 3, 15, 15, 3, 15, 8, 8, 15, 8, 15, 6, 15, 6, 15, 6, 15, 5, 15, 3, 15, 3, 8, 3, 15, 3, 8, 8, 15, 15, 3, 3, 15, 3, 8, 6, 15, 10, 8, 5, 3, 8, 15, 8, 6, 6, 10, 8, 15, 5, 15, 15, 10, 15, 8, 8, 15, 15, 3, 3, 15, 5, 10, 6, 10, 10, 8, 8, 9, 15, 10, 15, 6, 3, 15, 15, 8, 5, 15, 15, 3, 15, 6, 15, 6, 15, 8, 3, 15, 15, 3, 5, 15, 5, 15, 5, 15, 8, 15, 5, 15, 10, 15, 5, 15, 10, 15, 8, 15, 13, 15, 15, 3, 12, 15, 3, 15, 3, 8]];
const TERRAIN=['asphalt','animalmud','cobble','concrete','dirt','forestground','grass','gravel','meadow','mud','pebble','rock','roughmud','sand','stone'];
function header(w,h,code,mips,layers,f5,len1,len2){ const a=new Int32Array([0x44325347,4,len1,w,h,1,code,mips-1,layers,2,f5,0,0,0,len2]); if(f5===5){a[12]=1;a[13]=1;} return new Uint8Array(a.buffer); }
async function zlib(data){ const cs=new CompressionStream('deflate'); const wr=cs.writable.getWriter(); wr.write(data); wr.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()); }
const yieldUI=()=>new Promise(r=>setTimeout(r,0));
async function convert(layers,opts,progress){
  const name=opts.name.toLowerCase(), n=layers.length, L0=layers[0], dds=opts.dds;
  if(name.includes('detail')&&dds){ const cnt=Math.max(1,n-1), by=new Uint8Array(cnt*4);
    for(let i=0;i<cnt;i++){ const p=layers[i].rgba, m=p.length/4; let r=0,g=0,b=0; for(let k=0;k<m;k++){r+=p[k*4];g+=p[k*4+1];b+=p[k*4+2];} by.set([Math.floor(r/m)&255,Math.floor(g/m)&255,Math.floor(b/m)&255,255],i*4); }
    const z=await zlib(by); const h=header(cnt,1,4,1,1,5,z.length,by.length); const o=new Uint8Array(h.length+z.length); o.set(h);o.set(z,h.length); return o; }
  let w,h,code; const sc=opts.scale;
  if(n>1){ if(name.includes('building')){w=Math.max(1,Math.round(L0.w*sc));h=Math.max(1,Math.round(L0.h*sc));code=3;}
    else{ w=h=512; code=(name.includes('ground')&&name.includes('diffuse')&&!name.includes('groundlayer'))?3:4; } }
  else if(name.includes('_distance')){w=h=128;code=3;}
  else if(!name.includes('foliage')&&TERRAIN.some(t=>name.includes(t))){w=h=256;code=4;}
  else{ const s=name.includes('_specular')?0.5*sc:sc; w=Math.max(1,Math.round(L0.w*s)); h=Math.max(1,Math.round(L0.h*s));
    code=(dds&&dds.fmt===1)?3:(opts.hasAlpha?4:3); }
  if(opts.forceCode) code=opts.forceCode;
  const parts=[]; let mipCount=0, total=0;
  for(let li=0;li<n;li++){ let base=areaResize(layers[li].rgba,layers[li].w,layers[li].h,w,h); if(opts.flip) base=flipV(base,w,h);
    let cw=w,ch=h,cur=base,cw0=w,ch0=h; mipCount=0;
    for(;;){ if(cw!==cw0||ch!==ch0){ cur=areaResize(base,w,h,cw,ch); } parts.push(compress(cur,cw,ch)); mipCount++;
      if(progress) progress((li+mipCount/10)/n); await yieldUI();
      if(cw<=4||ch<=4) break; cw=Math.max(1,cw>>1); ch=Math.max(1,ch>>1); } }
  for(const p of parts) total+=p.length; const hd=header(w,h,code,mipCount,n,24,total,total); const out=new Uint8Array(60+total); out.set(hd); let o=60; for(const p of parts){out.set(p,o);o+=p.length;} return out;
}
async function decodeImage(bytes){
  const bmp=await createImageBitmap(new Blob([bytes]),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
  const c=new OffscreenCanvas(bmp.width,bmp.height), x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(bmp,0,0);
  const id=x.getImageData(0,0,bmp.width,bmp.height);
  let alpha=false;
  if(bytes[0]===0x89&&bytes[1]===0x50){ const ct=bytes[25]; alpha=ct===4||ct===6; for(let p=8;p+8<bytes.length;){ const l=(bytes[p]<<24|bytes[p+1]<<16|bytes[p+2]<<8|bytes[p+3])>>>0, t=String.fromCharCode(bytes[p+4],bytes[p+5],bytes[p+6],bytes[p+7]); if(t==='tRNS')alpha=true; if(t==='IDAT')break; p+=12+l; } }
  return {w:bmp.width,h:bmp.height,rgba:id.data,alpha};
}
return {convert,parseDDS,ddsDecode,decodeImage,compress,areaResize};
})();

// ===== ZIP + referências (i3d / xml) =====
(function(){
const td=new TextDecoder('utf-8'), te=new TextEncoder();
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=~0;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return ~c>>>0};
async function pipe(data,Cls,fmt){const s=new Cls(fmt);const w=s.writable.getWriter();w.write(data);w.close();return new Uint8Array(await new Response(s.readable).arrayBuffer())}
const inflate=d=>pipe(d,DecompressionStream,'deflate-raw'), deflate=d=>pipe(d,CompressionStream,'deflate-raw');
function readZip(b){
  const dv=new DataView(b.buffer,b.byteOffset,b.byteLength); let e=-1;
  for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--) if(dv.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0) throw new Error('não foi possível abrir o ZIP');
  const n=dv.getUint16(e+10,true); let p=dv.getUint32(e+16,true); if(p===0xFFFFFFFF) throw new Error('ZIP64 não suportado');
  const list=[];
  for(let i=0;i<n;i++){ if(dv.getUint32(p,true)!==0x02014b50) throw new Error('ZIP corrompido');
    const method=dv.getUint16(p+10,true), time=dv.getUint16(p+12,true), date=dv.getUint16(p+14,true),
      csize=dv.getUint32(p+20,true), usize=dv.getUint32(p+24,true), nl=dv.getUint16(p+28,true), el=dv.getUint16(p+30,true), cl=dv.getUint16(p+32,true), lo=dv.getUint32(p+42,true);
    const name=td.decode(b.subarray(p+46,p+46+nl));
    list.push({name,method,time,date,csize,usize,lo,dir:name.endsWith('/')}); p+=46+nl+el+cl; }
  return list;
}
async function entryData(b,en){
  const dv=new DataView(b.buffer,b.byteOffset,b.byteLength), s=en.lo+30+dv.getUint16(en.lo+26,true)+dv.getUint16(en.lo+28,true);
  const raw=b.subarray(s,s+en.csize);
  if(en.method===0) return raw.slice(); if(en.method===8) return inflate(raw); throw new Error('compressão ZIP não suportada: '+en.name);
}
async function writeZip(files){
  const parts=[],cen=[]; let off=0;
  const u16=(v)=>new Uint8Array([v&255,v>>8&255]), u32=(v)=>new Uint8Array([v&255,v>>8&255,v>>16&255,v>>>24]);
  const cat=(...a)=>{let n=0;a.forEach(x=>n+=x.length);const o=new Uint8Array(n);let q=0;a.forEach(x=>{o.set(x,q);q+=x.length});return o};
  for(const f of files){ const nm=te.encode(f.name), crc=crc32(f.data); let cd=f.data,m=0;
    if(!f.name.endsWith('/')&&f.data.length>64){ const z=await deflate(f.data); if(z.length<f.data.length){cd=z;m=8} }
    const lh=cat(u32(0x04034b50),u16(20),u16(0x0800),u16(m),u16(f.time),u16(f.date),u32(crc),u32(cd.length),u32(f.data.length),u16(nm.length),u16(0),nm);
    parts.push(lh,cd);
    cen.push(cat(u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(m),u16(f.time),u16(f.date),u32(crc),u32(cd.length),u32(f.data.length),u16(nm.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(off),nm));
    off+=lh.length+cd.length; }
  const cs=cen.reduce((a,x)=>a+x.length,0);
  return cat(...parts,...cen,u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(cs),u32(off),u16(0));
}
const IMG=/\.(dds|png|jpe?g)$/i, REF=/\.(dds|png|jpe?g)(?![A-Za-z0-9_])/gi, TXT=/\.(i3d|xml)$/i;
const base=n=>n.slice(n.lastIndexOf('/')+1), astName=n=>n.replace(IMG,'')+'.ast';
async function convertImage(bytes,name,opts,progress){
  let layers,dds=null,alpha=false;
  if(bytes[0]===68&&bytes[1]===68&&bytes[2]===83&&bytes[3]===32){ dds=AST.parseDDS(bytes); layers=[]; for(let k=0;k<dds.arr;k++) layers.push({rgba:AST.ddsDecode(dds,k),w:dds.width,h:dds.height}); alpha=true; }
  else{ const im=await AST.decodeImage(bytes); layers=[{rgba:im.rgba,w:im.w,h:im.h}]; alpha=im.alpha; }
  return AST.convert(layers,{name,scale:opts.scale,flip:opts.flip,hasAlpha:alpha,dds},progress);
}
AST.convertZip=async function(zipBytes,opts={},log=()=>{},progress=()=>{}){
  opts=Object.assign({scale:0.5,flip:true},opts);
  const list=readZip(zipBytes), out=[], converted=new Map(), existing=new Set(list.map(e=>e.name.toLowerCase())); let ok=0,fail=0,refs=0;
  let keep=new Set(); const md=list.find(e=>/(^|\/)moddesc\.xml$/i.test(e.name));
  let storeIconPath='',storeIconPngPath='',storeIconRef='';
  if(md){
    const t=td.decode(await entryData(zipBytes,md));
    const match=t.match(/<iconFilename>\s*([^<\s]+)\s*<\/iconFilename>/i);
    if(match){
      storeIconRef=match[1].trim();
      const mdDir=md.name.includes('/')?md.name.slice(0,md.name.lastIndexOf('/')+1):'';
      const parts=[];
      for(const part of (mdDir+storeIconRef).replace(/\\/g,'/').split('/')){if(part==='..')parts.pop();else if(part!=='.'&&part!=='')parts.push(part);}
      storeIconPath=parts.join('/');
      storeIconPngPath=storeIconPath.replace(/\.(dds|jpe?g|png)$/i,'.png');
      keep.add(storeIconPath.toLowerCase());
    }
  }
  const imgs=list.filter(e=>!e.dir&&IMG.test(e.name)&&!keep.has(e.name.toLowerCase()));
  const convertedBases=new Set();
  let done=0;
  for(const e of list){
    const meta={time:e.time,date:e.date};
    if(e.dir){ out.push({name:e.name,data:new Uint8Array(0),...meta}); continue; }
    const data=await entryData(zipBytes,e);
    if(storeIconPath&&e.name.toLowerCase()===storeIconPath.toLowerCase()){
      if(/\.png$/i.test(e.name)) out.push({name:e.name,data,...meta});
      else{
        if(typeof PNGJS==='undefined'||!PNGJS.toPNG)throw new Error('Motor PNG não disponível para converter o ícone da loja.');
        const icon=await PNGJS.toPNG(data,base(e.name),{flip:true});
        out.push({name:storeIconPngPath,data:icon.png,...meta});
        log('ÍCONE  '+e.name+' → '+base(storeIconPngPath)+' (PNG obrigatório no modDesc.xml)');
      }
      progress(++done/Math.max(1,imgs.length)); await new Promise(r=>setTimeout(r)); continue;
    }
    if(imgs.includes(e)){
      const an=astName(e.name), key=an.toLowerCase();
      if(existing.has(key)||converted.has(key)){ if(existing.has(key))convertedBases.add(base(e.name).toLowerCase()); log('IGNORADO  '+e.name+': já existe '+base(an)+'; DDS original descartado'); }
      else{ try{ const r=await convertImage(data,base(e.name),opts); converted.set(key,e.name); convertedBases.add(base(e.name).toLowerCase()); out.push({name:an,data:r,...meta}); ok++; log('OK  '+e.name+' → '+base(an)); }
        catch(x){ fail++; keep.add(e.name.toLowerCase()); log('AVISO  '+e.name+': não foi possível converter; arquivo original mantido. '+x.message); out.push({name:e.name,data,...meta}); } }
      progress(++done/Math.max(1,imgs.length)); await new Promise(r=>setTimeout(r)); continue; }
    if(TXT.test(e.name)&&!(opts.skipModDesc!==false&&/(^|\/)moddesc\.xml$/i.test(e.name))){
      let t=td.decode(data);
      if(md&&e.name===md.name&&storeIconPath&&!/\.png$/i.test(storeIconRef)){
        t=t.replace(/(<iconFilename>\s*)[^<]+(\s*<\/iconFilename>)/i,(m,a,b)=>a+storeIconPngPath.slice(md.name.includes('/')?md.name.lastIndexOf('/')+1:0)+b);
      }
      let c=0; const nt=t.replace(REF,(m,x,off)=>{ const s=t.lastIndexOf('"',off), q=t.lastIndexOf("'",off), st=Math.max(s,q,t.lastIndexOf('>',off))+1, ref=t.slice(st,off+m.length).toLowerCase();
        const iconOpen=t.lastIndexOf('<iconFilename>',off),iconClose=t.lastIndexOf('</iconFilename>',off);
        if(iconOpen>iconClose||keep.has(ref)||!convertedBases.has(base(ref).toLowerCase())) return m; c++; return '.ast'; });
      if(c){ refs+=c; log('REF  '+e.name+': '+c+' referência(s) → .ast'); out.push({name:e.name,data:te.encode(nt),...meta}); continue; } }
    out.push({name:e.name,data,...meta});
  }
  const zip=await writeZip(out);
  return {zip,converted:ok,failed:fail,refs};
};
})();

// png.js — converte AST/DDS/JPG de um ZIP para PNG e atualiza .i3d/.xml
const PNGJS=(()=>{
const ASTC_WU=[[0, 64], [0, 32, 64], [0, 21, 43, 64], [0, 16, 32, 48, 64], [0, 64, 12, 52, 25, 39], [0, 9, 18, 27, 37, 46, 55, 64], [0, 64, 7, 57, 14, 50, 21, 43, 28, 36], [0, 64, 17, 47, 5, 59, 23, 41, 11, 53, 28, 36], [0, 4, 8, 12, 17, 21, 25, 29, 35, 39, 43, 47, 52, 56, 60, 64], [0, 64, 16, 48, 3, 61, 19, 45, 6, 58, 23, 41, 9, 55, 26, 38, 13, 51, 29, 35], [0, 64, 8, 56, 16, 48, 24, 40, 2, 62, 11, 53, 19, 45, 27, 37, 5, 59, 13, 51, 22, 42, 30, 34], [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64]],ASTC_CU=[[0, 255, 51, 204, 102, 153], [0, 36, 73, 109, 146, 182, 219, 255], [0, 255, 28, 227, 56, 199, 84, 171, 113, 142], [0, 255, 69, 186, 23, 232, 92, 163, 46, 209, 116, 139], [0, 17, 34, 51, 68, 85, 102, 119, 136, 153, 170, 187, 204, 221, 238, 255], [0, 255, 67, 188, 13, 242, 80, 175, 27, 228, 94, 161, 40, 215, 107, 148, 54, 201, 121, 134], [0, 255, 33, 222, 66, 189, 99, 156, 11, 244, 44, 211, 77, 178, 110, 145, 22, 233, 55, 200, 88, 167, 121, 134], [0, 8, 16, 24, 33, 41, 49, 57, 66, 74, 82, 90, 99, 107, 115, 123, 132, 140, 148, 156, 165, 173, 181, 189, 198, 206, 214, 222, 231, 239, 247, 255], [0, 255, 32, 223, 65, 190, 97, 158, 6, 249, 39, 216, 71, 184, 104, 151, 13, 242, 45, 210, 78, 177, 110, 145, 19, 236, 52, 203, 84, 171, 117, 138, 26, 229, 58, 197, 91, 164, 123, 132], [0, 255, 16, 239, 32, 223, 48, 207, 65, 190, 81, 174, 97, 158, 113, 142, 5, 250, 21, 234, 38, 217, 54, 201, 70, 185, 86, 169, 103, 152, 119, 136, 11, 244, 27, 228, 43, 212, 59, 196, 76, 179, 92, 163, 108, 147, 124, 131], [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 65, 69, 73, 77, 81, 85, 89, 93, 97, 101, 105, 109, 113, 117, 121, 125, 130, 134, 138, 142, 146, 150, 154, 158, 162, 166, 170, 174, 178, 182, 186, 190, 195, 199, 203, 207, 211, 215, 219, 223, 227, 231, 235, 239, 243, 247, 251, 255], [0, 255, 16, 239, 32, 223, 48, 207, 64, 191, 80, 175, 96, 159, 112, 143, 3, 252, 19, 236, 35, 220, 51, 204, 67, 188, 83, 172, 100, 155, 116, 139, 6, 249, 22, 233, 38, 217, 54, 201, 71, 184, 87, 168, 103, 152, 119, 136, 9, 246, 25, 230, 42, 213, 58, 197, 74, 181, 90, 165, 106, 149, 122, 133, 13, 242, 29, 226, 45, 210, 61, 194, 77, 178, 93, 162, 109, 146, 125, 130], [0, 255, 8, 247, 16, 239, 24, 231, 32, 223, 40, 215, 48, 207, 56, 199, 64, 191, 72, 183, 80, 175, 88, 167, 96, 159, 104, 151, 112, 143, 120, 135, 2, 253, 10, 245, 18, 237, 26, 229, 35, 220, 43, 212, 51, 204, 59, 196, 67, 188, 75, 180, 83, 172, 91, 164, 99, 156, 107, 148, 115, 140, 123, 132, 5, 250, 13, 242, 21, 234, 29, 226, 37, 218, 45, 210, 53, 202, 61, 194, 70, 185, 78, 177, 86, 169, 94, 161, 102, 153, 110, 145, 118, 137, 126, 129], [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64, 66, 68, 70, 72, 74, 76, 78, 80, 82, 84, 86, 88, 90, 92, 94, 96, 98, 100, 102, 104, 106, 108, 110, 112, 114, 116, 118, 120, 122, 124, 126, 129, 131, 133, 135, 137, 139, 141, 143, 145, 147, 149, 151, 153, 155, 157, 159, 161, 163, 165, 167, 169, 171, 173, 175, 177, 179, 181, 183, 185, 187, 189, 191, 193, 195, 197, 199, 201, 203, 205, 207, 209, 211, 213, 215, 217, 219, 221, 223, 225, 227, 229, 231, 233, 235, 237, 239, 241, 243, 245, 247, 249, 251, 253, 255], [0, 255, 8, 247, 16, 239, 24, 231, 32, 223, 40, 215, 48, 207, 56, 199, 64, 191, 72, 183, 80, 175, 88, 167, 96, 159, 104, 151, 112, 143, 120, 135, 1, 254, 9, 246, 17, 238, 25, 230, 33, 222, 41, 214, 49, 206, 57, 198, 65, 190, 73, 182, 81, 174, 89, 166, 97, 158, 105, 150, 113, 142, 121, 134, 3, 252, 11, 244, 19, 236, 27, 228, 35, 220, 43, 212, 51, 204, 59, 196, 67, 188, 75, 180, 83, 172, 91, 164, 99, 156, 107, 148, 115, 140, 123, 132, 4, 251, 12, 243, 20, 235, 28, 227, 36, 219, 44, 211, 52, 203, 60, 195, 68, 187, 76, 179, 84, 171, 92, 163, 100, 155, 108, 147, 116, 139, 124, 131, 6, 249, 14, 241, 22, 233, 30, 225, 38, 217, 46, 209, 54, 201, 62, 193, 70, 185, 78, 177, 86, 169, 94, 161, 102, 153, 110, 145, 118, 137, 126, 129], [0, 255, 4, 251, 8, 247, 12, 243, 16, 239, 20, 235, 24, 231, 28, 227, 32, 223, 36, 219, 40, 215, 44, 211, 48, 207, 52, 203, 56, 199, 60, 195, 64, 191, 68, 187, 72, 183, 76, 179, 80, 175, 84, 171, 88, 167, 92, 163, 96, 159, 100, 155, 104, 151, 108, 147, 112, 143, 116, 139, 120, 135, 124, 131, 1, 254, 5, 250, 9, 246, 13, 242, 17, 238, 21, 234, 25, 230, 29, 226, 33, 222, 37, 218, 41, 214, 45, 210, 49, 206, 53, 202, 57, 198, 61, 194, 65, 190, 69, 186, 73, 182, 77, 178, 81, 174, 85, 170, 89, 166, 93, 162, 97, 158, 101, 154, 105, 150, 109, 146, 113, 142, 117, 138, 121, 134, 125, 130, 2, 253, 6, 249, 10, 245, 14, 241, 18, 237, 22, 233, 26, 229, 30, 225, 34, 221, 38, 217, 42, 213, 46, 209, 50, 205, 54, 201, 58, 197, 62, 193, 66, 189, 70, 185, 74, 181, 78, 177, 82, 173, 86, 169, 90, 165, 94, 161, 98, 157, 102, 153, 106, 149, 110, 145, 114, 141, 118, 137, 122, 133, 126, 129], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255]],ASTC_TRIT=[0,0,0,0,0,1,0,0,0,0,2,0,0,0,0,0,0,2,0,0,0,1,0,0,0,1,1,0,0,0,2,1,0,0,0,1,0,2,0,0,0,2,0,0,0,1,2,0,0,0,2,2,0,0,0,2,0,2,0,0,0,2,2,0,0,1,2,2,0,0,2,2,2,0,0,2,0,2,0,0,0,0,1,0,0,1,0,1,0,0,2,0,1,0,0,0,1,2,0,0,0,1,1,0,0,1,1,1,0,0,2,1,1,0,0,1,1,2,0,0,0,2,1,0,0,1,2,1,0,0,2,2,1,0,0,2,1,2,0,0,0,0,0,2,2,1,0,0,2,2,2,0,0,2,2,0,0,2,2,2,0,0,0,1,0,1,0,0,1,0,2,0,0,1,0,0,0,2,1,0,0,1,0,1,0,1,1,0,1,0,2,1,0,1,0,1,0,2,1,0,0,2,0,1,0,1,2,0,1,0,2,2,0,1,0,2,0,2,1,0,0,2,2,1,0,1,2,2,1,0,2,2,2,1,0,2,0,2,1,0,0,0,1,1,0,1,0,1,1,0,2,0,1,1,0,0,1,2,1,0,0,1,1,1,0,1,1,1,1,0,2,1,1,1,0,1,1,2,1,0,0,2,1,1,0,1,2,1,1,0,2,2,1,1,0,2,1,2,1,0,0,1,0,2,2,1,1,0,2,2,2,1,0,2,2,1,0,2,2,2,0,0,0,2,0,1,0,0,2,0,2,0,0,2,0,0,0,2,2,0,0,1,0,2,0,1,1,0,2,0,2,1,0,2,0,1,0,2,2,0,0,2,0,2,0,1,2,0,2,0,2,2,0,2,0,2,0,2,2,0,0,2,2,2,0,1,2,2,2,0,2,2,2,2,0,2,0,2,2,0,0,0,1,2,0,1,0,1,2,0,2,0,1,2,0,0,1,2,2,0,0,1,1,2,0,1,1,1,2,0,2,1,1,2,0,1,1,2,2,0,0,2,1,2,0,1,2,1,2,0,2,2,1,2,0,2,1,2,2,0,0,2,0,2,2,1,2,0,2,2,2,2,0,2,2,2,0,2,2,2,0,0,0,0,2,1,0,0,0,2,2,0,0,0,2,0,0,2,0,2,0,1,0,0,2,1,1,0,0,2,2,1,0,0,2,1,0,2,0,2,0,2,0,0,2,1,2,0,0,2,2,2,0,0,2,2,0,2,0,2,0,2,2,0,2,1,2,2,0,2,2,2,2,0,2,2,0,2,0,2,0,0,1,0,2,1,0,1,0,2,2,0,1,0,2,0,1,2,0,2,0,1,1,0,2,1,1,1,0,2,2,1,1,0,2,1,1,2,0,2,0,2,1,0,2,1,2,1,0,2,2,2,1,0,2,2,1,2,0,2,0,2,2,2,2,1,2,2,2,2,2,2,2,2,2,2,0,2,2,2,0,0,0,0,1,1,0,0,0,1,2,0,0,0,1,0,0,2,0,1,0,1,0,0,1,1,1,0,0,1,2,1,0,0,1,1,0,2,0,1,0,2,0,0,1,1,2,0,0,1,2,2,0,0,1,2,0,2,0,1,0,2,2,0,1,1,2,2,0,1,2,2,2,0,1,2,0,2,0,1,0,0,1,0,1,1,0,1,0,1,2,0,1,0,1,0,1,2,0,1,0,1,1,0,1,1,1,1,0,1,2,1,1,0,1,1,1,2,0,1,0,2,1,0,1,1,2,1,0,1,2,2,1,0,1,2,1,2,0,1,0,0,1,2,2,1,0,1,2,2,2,0,1,2,2,0,1,2,2,2,0,0,0,1,1,1,0,0,1,1,2,0,0,1,1,0,0,2,1,1,0,1,0,1,1,1,1,0,1,1,2,1,0,1,1,1,0,2,1,1,0,2,0,1,1,1,2,0,1,1,2,2,0,1,1,2,0,2,1,1,0,2,2,1,1,1,2,2,1,1,2,2,2,1,1,2,0,2,1,1,0,0,1,1,1,1,0,1,1,1,2,0,1,1,1,0,1,2,1,1,0,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,2,1,1,0,2,1,1,1,1,2,1,1,1,2,2,1,1,1,2,1,2,1,1,0,1,1,2,2,1,1,1,2,2,2,1,1,2,2,1,1,2,2,2,0,0,0,2,1,1,0,0,2,1,2,0,0,2,1,0,0,2,2,1,0,1,0,2,1,1,1,0,2,1,2,1,0,2,1,1,0,2,2,1,0,2,0,2,1,1,2,0,2,1,2,2,0,2,1,2,0,2,2,1,0,2,2,2,1,1,2,2,2,1,2,2,2,2,1,2,0,2,2,1,0,0,1,2,1,1,0,1,2,1,2,0,1,2,1,0,1,2,2,1,0,1,1,2,1,1,1,1,2,1,2,1,1,2,1,1,1,2,2,1,0,2,1,2,1,1,2,1,2,1,2,2,1,2,1,2,1,2,2,1,0,2,1,2,2,1,2,1,2,2,2,2,1,2,2,2,1,2,2,2,0,0,0,1,2,1,0,0,1,2,2,0,0,1,2,0,0,2,1,2,0,1,0,1,2,1,1,0,1,2,2,1,0,1,2,1,0,2,1,2,0,2,0,1,2,1,2,0,1,2,2,2,0,1,2,2,0,2,1,2,0,2,2,1,2,1,2,2,1,2,2,2,2,1,2,2,0,2,1,2,0,0,1,1,2,1,0,1,1,2,2,0,1,1,2,0,1,2,1,2,0,1,1,1,2,1,1,1,1,2,2,1,1,1,2,1,1,2,1,2,0,2,1,1,2,1,2,1,1,2,2,2,1,1,2,2,1,2,1,2,0,2,2,2,2,1,2,2,2,2,2,2,2,2,2,2,1,2,2,2],ASTC_QUINT=[0,0,0,1,0,0,2,0,0,3,0,0,4,0,0,0,4,0,4,4,0,4,4,4,0,1,0,1,1,0,2,1,0,3,1,0,4,1,0,1,4,0,4,4,1,4,4,4,0,2,0,1,2,0,2,2,0,3,2,0,4,2,0,2,4,0,4,4,2,4,4,4,0,3,0,1,3,0,2,3,0,3,3,0,4,3,0,3,4,0,4,4,3,4,4,4,0,0,1,1,0,1,2,0,1,3,0,1,4,0,1,0,4,1,4,0,4,0,4,4,0,1,1,1,1,1,2,1,1,3,1,1,4,1,1,1,4,1,4,1,4,1,4,4,0,2,1,1,2,1,2,2,1,3,2,1,4,2,1,2,4,1,4,2,4,2,4,4,0,3,1,1,3,1,2,3,1,3,3,1,4,3,1,3,4,1,4,3,4,3,4,4,0,0,2,1,0,2,2,0,2,3,0,2,4,0,2,0,4,2,2,0,4,3,0,4,0,1,2,1,1,2,2,1,2,3,1,2,4,1,2,1,4,2,2,1,4,3,1,4,0,2,2,1,2,2,2,2,2,3,2,2,4,2,2,2,4,2,2,2,4,3,2,4,0,3,2,1,3,2,2,3,2,3,3,2,4,3,2,3,4,2,2,3,4,3,3,4,0,0,3,1,0,3,2,0,3,3,0,3,4,0,3,0,4,3,0,0,4,1,0,4,0,1,3,1,1,3,2,1,3,3,1,3,4,1,3,1,4,3,0,1,4,1,1,4,0,2,3,1,2,3,2,2,3,3,2,3,4,2,3,2,4,3,0,2,4,1,2,4,0,3,3,1,3,3,2,3,3,3,3,3,4,3,3,3,4,3,0,3,4,1,3,4];
const QL=[2,3,4,5,6,8,10,12,16,20,24,32,40,48,64,80,96,128,160,192,256];
const QI=QL.map(n=>{let t=0,q=0,k=n; if(n%3===0&&((n/3)&(n/3-1))===0){t=1;k=n/3} else if(n%5===0&&((n/5)&(n/5-1))===0){q=1;k=n/5} return {n:Math.log2(k),t,q}});
const iseBits=(c,l)=>{const i=QI[l];return c*i.n+(i.t?((8*c+4)/5|0):i.q?((7*c+2)/3|0):0)};
function readISE(rd,count,l){ const {n,t,q}=QI[l], out=[];
  if(!t&&!q){ for(let i=0;i<count;i++) out.push(rd(n)); return out; }
  const gs=t?5:3, tb=t?[2,2,1,2,1]:[3,2,2];
  for(let g=0;g<count;g+=gs){ const k=Math.min(gs,count-g), m=[]; let T=0,sh=0;
    for(let i=0;i<k;i++){ m.push(rd(n)); T|=rd(tb[i])<<sh; sh+=tb[i]; }
    for(let i=0;i<k;i++){ const D=t?ASTC_TRIT[T*5+i]:ASTC_QUINT[T*3+i]; out.push((D<<n)|m[i]); } }
  return out; }
function astcMode(bm){
  let base=(bm>>4)&1, H=(bm>>9)&1, D=(bm>>10)&1, A=(bm>>5)&3, wx=0, wy=0;
  if((bm&3)!==0){ base|=(bm&3)<<1; let B=(bm>>7)&3;
    switch((bm>>2)&3){ case 0:wx=B+4;wy=A+2;break; case 1:wx=B+8;wy=A+2;break; case 2:wx=A+2;wy=B+8;break;
      case 3:B&=1; if(bm&0x100){wx=B+2;wy=A+2}else{wx=A+2;wy=B+6} } }
  else{ base|=((bm>>2)&3)<<1; if(((bm>>2)&3)===0) return null; const B=(bm>>9)&3;
    switch((bm>>7)&3){ case 0:wx=12;wy=A+2;break; case 1:wx=A+2;wy=12;break; case 2:wx=A+6;wy=B+6;D=0;H=0;break;
      case 3: if(((bm>>5)&3)===0){wx=6;wy=10}else if(((bm>>5)&3)===1){wx=10;wy=6}else return null; } }
  return [wx,wy,D,(base-2)+6*H]; }
function hash52(p){ p>>>=0; p^=p>>>15; p=(p-(p<<17))>>>0; p=(p+(p<<7))>>>0; p=(p+(p<<4))>>>0; p^=p>>>5; p=(p+(p<<16))>>>0; p^=p>>>7; p^=p>>>3; p^=(p<<6)>>>0; p^=p>>>17; return p>>>0; }
function selPart(seed,x,y,pc){ seed=(seed+(pc-1)*1024)>>>0; const r=hash52(seed);
  let s=[r&15,(r>>>4)&15,(r>>>8)&15,(r>>>12)&15,(r>>>16)&15,(r>>>20)&15,(r>>>24)&15,(r>>>28)&15,(r>>>18)&15,(r>>>22)&15,(r>>>26)&15,((r>>>30)|(r<<2))&15].map(v=>v*v);
  let sh1,sh2; if(seed&1){sh1=(seed&2)?4:5;sh2=pc===3?6:5}else{sh1=pc===3?6:5;sh2=(seed&2)?4:5}
  const sh3=(seed&16)?sh1:sh2;
  s[0]>>=sh1;s[1]>>=sh2;s[2]>>=sh1;s[3]>>=sh2;s[4]>>=sh1;s[5]>>=sh2;s[6]>>=sh1;s[7]>>=sh2;s[8]>>=sh3;s[9]>>=sh3;s[10]>>=sh3;s[11]>>=sh3;
  let a=(s[0]*x+s[1]*y+(r>>>14))&63,b=(s[2]*x+s[3]*y+(r>>>10))&63,c=(s[4]*x+s[5]*y+(r>>>6))&63,d=(s[6]*x+s[7]*y+(r>>>2))&63;
  if(pc<4)d=0; if(pc<3)c=0;
  return (a>=b&&a>=c&&a>=d)?0:(b>=c&&b>=d)?1:(c>=d)?2:3; }
const bc=(r,g,b,a)=>[(r+b)>>1,(g+b)>>1,b,a], cl=v=>v<0?0:v>255?255:v;
function bts(a,b){ b=(b>>1)|(a&0x80); a=(a>>1)&0x3F; if(a&0x20)a-=0x40; return [a,b]; }
function cemEnds(cem,v){
  switch(cem){
    case 0: return [[v[0],v[0],v[0],255],[v[1],v[1],v[1],255]];
    case 1:{ const l0=(v[0]>>2)|(v[1]&0xC0), l1=Math.min(255,l0+(v[1]&0x3F)); return [[l0,l0,l0,255],[l1,l1,l1,255]]; }
    case 4: return [[v[0],v[0],v[0],v[2]],[v[1],v[1],v[1],v[3]]];
    case 5:{ let [o1,b1]=bts(v[1],v[0]), [o2,b2]=bts(v[3],v[2]); const h=cl(b1+o1),a1=cl(b2+o2); return [[b1,b1,b1,b2],[h,h,h,a1]]; }
    case 6: return [[(v[0]*v[3])>>8,(v[1]*v[3])>>8,(v[2]*v[3])>>8,255],[v[0],v[1],v[2],255]];
    case 8: return (v[1]+v[3]+v[5]>=v[0]+v[2]+v[4])?[[v[0],v[2],v[4],255],[v[1],v[3],v[5],255]]:[bc(v[1],v[3],v[5],255),bc(v[0],v[2],v[4],255)];
    case 9:{ const r=bts(v[1],v[0]),g=bts(v[3],v[2]),b=bts(v[5],v[4]); const c0=[r[1],g[1],b[1],255], c1=[cl(r[1]+r[0]),cl(g[1]+g[0]),cl(b[1]+b[0]),255];
      return (r[0]+g[0]+b[0]<0)?[bc(c1[0],c1[1],c1[2],255),bc(c0[0],c0[1],c0[2],255)]:[c0,c1]; }
    case 10: return [[(v[0]*v[3])>>8,(v[1]*v[3])>>8,(v[2]*v[3])>>8,v[4]],[v[0],v[1],v[2],v[5]]];
    case 12: return (v[1]+v[3]+v[5]>=v[0]+v[2]+v[4])?[[v[0],v[2],v[4],v[6]],[v[1],v[3],v[5],v[7]]]:[bc(v[1],v[3],v[5],v[7]),bc(v[0],v[2],v[4],v[6])];
    case 13:{ const r=bts(v[1],v[0]),g=bts(v[3],v[2]),b=bts(v[5],v[4]),a=bts(v[7],v[6]); const c0=[r[1],g[1],b[1],a[1]], c1=[cl(r[1]+r[0]),cl(g[1]+g[0]),cl(b[1]+b[0]),cl(a[1]+a[0])];
      return (r[0]+g[0]+b[0]<0)?[bc(c1[0],c1[1],c1[2],c1[3]),bc(c0[0],c0[1],c0[2],c0[3])]:[c0,c1]; }
  } return null; }
const ERRPX=[255,0,255,255];
function astcBlock(b,p,px){
  const bit=i=>(b[p+(i>>3)]>>(i&7))&1, rd0=(pos,n)=>{let v=0;for(let i=0;i<n;i++)v|=bit(pos+i)<<i;return v};
  const bm=rd0(0,11);
  if((bm&0x1FF)===0x1FC){ if(bm&0x200) return err(px);
    for(let i=0;i<36;i++) for(let c=0;c<4;c++) px[i*4+c]=(b[p+8+c*2+1]); return true; }
  const m=astcMode(bm); if(!m) return err(px); const [wx,wy,dual,qm]=m;
  if(wx>6||wy>6||qm>11) return err(px);
  const nw=wx*wy*(dual?2:1), wbits=iseBits(nw,qm); if(wbits<24||wbits>96) return err(px);
  const pc=rd0(11,2)+1; if(dual&&pc===4) return err(px);
  let below=128-wbits, ccs=0; if(dual){ below-=2; ccs=rd0(below,2); }
  const cems=[]; let cstart,hi=0;
  if(pc===1){ cems.push(rd0(13,4)); cstart=17; }
  else{ hi=3*pc-4; below-=hi; const et=rd0(23,6)|(rd0(below,hi)<<6), base=et&3;
    if(base===0){ for(let i=0;i<pc;i++) cems.push((et>>2)&15); hi=0; }
    else{ let bp=2; const pcl=base-1; for(let i=0;i<pc;i++){cems.push(((et>>bp)&1)+pcl);bp++} for(let i=0;i<pc;i++){cems[i]=(cems[i]<<2)|((et>>bp)&3);bp+=2} }
    cstart=29; }
  for(const c of cems) if(c===2||c===3||c===7||c===11||c>=14) return err(px);
  let nv=0; for(const c of cems) nv+=((c>>2)+1)*2; if(nv>18) return err(px);
  const avail=128-wbits-cstart-(dual?2:0)-hi; let cq=-1; for(let l=4;l<21;l++) if(iseBits(nv,l)<=avail) cq=l; if(cq<0) return err(px);
  let pos=cstart; const cv=readISE(n=>{const v=rd0(pos,n);pos+=n;return v},nv,cq).map(v=>ASTC_CU[cq-4][v]);
  let wp=0; const rdw=n=>{let v=0;for(let i=0;i<n;i++)v|=bit(127-(wp+i))<<i;wp+=n;return v};
  const wr=readISE(rdw,nw,qm).map(v=>ASTC_WU[qm][v]);
  const ends=[]; let k=0; for(const c of cems){ const n=((c>>2)+1)*2, e=cemEnds(c,cv.slice(k,k+n)); k+=n; if(!e) return err(px); ends.push(e); }
  const pidx=pc>1?rd0(13,10):0;
  const W=[new Int32Array(36),new Int32Array(36)];
  const Dx=((1024+(6>>1))/(6-1))|0;
  for(let t=0;t<6;t++)for(let s=0;s<6;s++){ const gs=(Dx*s*(wx-1)+32)>>6, gt=(Dx*t*(wy-1)+32)>>6, js=gs>>4,fs=gs&15,jt=gt>>4,ft=gt&15, v0=js+jt*wx;
    const p00=(16-fs)*(16-ft),p01=fs*(16-ft),p10=(16-fs)*ft,p11=fs*ft;
    for(let pl=0;pl<(dual?2:1);pl++){ const g=(i)=>wr[(i)*(dual?2:1)+pl]; W[pl][t*6+s]=(p00*g(v0)+p01*g(v0+1)+p10*g(v0+wx)+p11*g(v0+wx+1)+128)>>8; } }
  for(let t=0;t<6;t++)for(let s=0;s<6;s++){ const i=t*6+s, part=pc>1?selPart(pidx,s,t,pc):0, [e0,e1]=ends[part];
    for(let c=0;c<4;c++){ const w=(dual&&c===ccs)?W[1][i]:W[0][i]; const c16=((e0[c]*257)*(64-w)+(e1[c]*257)*w+32)>>6; px[i*4+c]=(c16+128)/257|0; } }
  return true; }
function err(px){ for(let i=0;i<36;i++)px.set(ERRPX,i*4); return false; }
function astDecode(u8,flip){
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  if(u8.length<60||dv.getUint32(0,true)!==0x44325347) throw new Error('não é um AST (GS2D)');
  const w=dv.getInt32(12,true),h=dv.getInt32(16,true),layers=dv.getInt32(32,true),f10=dv.getInt32(40,true);
  if(f10!==24) throw new Error('AST de detalhe/formato não suportado ('+f10+')');
  const bx=Math.ceil(w/6),by=Math.ceil(h/6); if(60+bx*by*16>u8.length) throw new Error('AST truncado');
  const out=new Uint8ClampedArray(w*h*4), px=new Uint8Array(144); let bad=0;
  for(let y=0;y<by;y++)for(let x=0;x<bx;x++){ if(!astcBlock(u8,60+(y*bx+x)*16,px)) bad++;
    for(let j=0;j<6;j++){ const yy=y*6+j; if(yy>=h)break; for(let i=0;i<6;i++){ const xx=x*6+i; if(xx>=w)break; const o=((flip?h-1-yy:yy)*w+xx)*4; out.set(px.subarray((j*6+i)*4,(j*6+i)*4+4),o); } } }
  return {w,h,rgba:out,layers,bad};
}

const td=new TextDecoder('utf-8'), te=new TextEncoder();
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=~0;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return ~c>>>0};
async function pipe(data,Cls,fmt){const s=new Cls(fmt);const w=s.writable.getWriter();w.write(data);w.close();return new Uint8Array(await new Response(s.readable).arrayBuffer())}
const inflate=d=>pipe(d,DecompressionStream,'deflate-raw'), deflate=d=>pipe(d,CompressionStream,'deflate-raw');
function readZip(b){
  const dv=new DataView(b.buffer,b.byteOffset,b.byteLength); let e=-1;
  for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--) if(dv.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0) throw new Error('não foi possível abrir o ZIP');
  const n=dv.getUint16(e+10,true); let p=dv.getUint32(e+16,true); if(p===0xFFFFFFFF) throw new Error('ZIP64 não suportado');
  const list=[];
  for(let i=0;i<n;i++){ if(dv.getUint32(p,true)!==0x02014b50) throw new Error('ZIP corrompido');
    const method=dv.getUint16(p+10,true), time=dv.getUint16(p+12,true), date=dv.getUint16(p+14,true),
      csize=dv.getUint32(p+20,true), usize=dv.getUint32(p+24,true), nl=dv.getUint16(p+28,true), el=dv.getUint16(p+30,true), cl=dv.getUint16(p+32,true), lo=dv.getUint32(p+42,true);
    const name=td.decode(b.subarray(p+46,p+46+nl));
    list.push({name,method,time,date,csize,usize,lo,dir:name.endsWith('/')}); p+=46+nl+el+cl; }
  return list;
}
async function entryData(b,en){
  const dv=new DataView(b.buffer,b.byteOffset,b.byteLength), s=en.lo+30+dv.getUint16(en.lo+26,true)+dv.getUint16(en.lo+28,true);
  const raw=b.subarray(s,s+en.csize);
  if(en.method===0) return raw.slice(); if(en.method===8) return inflate(raw); throw new Error('compressão ZIP não suportada: '+en.name);
}
async function writeZip(files){
  const parts=[],cen=[]; let off=0;
  const u16=(v)=>new Uint8Array([v&255,v>>8&255]), u32=(v)=>new Uint8Array([v&255,v>>8&255,v>>16&255,v>>>24]);
  const cat=(...a)=>{let n=0;a.forEach(x=>n+=x.length);const o=new Uint8Array(n);let q=0;a.forEach(x=>{o.set(x,q);q+=x.length});return o};
  for(const f of files){ const nm=te.encode(f.name), crc=crc32(f.data); let cd=f.data,m=0;
    if(!f.name.endsWith('/')&&f.data.length>64){ const z=await deflate(f.data); if(z.length<f.data.length){cd=z;m=8} }
    const lh=cat(u32(0x04034b50),u16(20),u16(0x0800),u16(m),u16(f.time),u16(f.date),u32(crc),u32(cd.length),u32(f.data.length),u16(nm.length),u16(0),nm);
    parts.push(lh,cd);
    cen.push(cat(u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(m),u16(f.time),u16(f.date),u32(crc),u32(cd.length),u32(f.data.length),u16(nm.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(off),nm));
    off+=lh.length+cd.length; }
  const cs=cen.reduce((a,x)=>a+x.length,0);
  return cat(...parts,...cen,u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(cs),u32(off),u16(0));
}

const IMGIN=/\.(ast|dds|jpe?g)$/i, REFIN=/\.(ast|dds|jpe?g)(?![A-Za-z0-9_])/gi, TXT=/\.(i3d|xml)$/i;
const base=n=>n.slice(n.lastIndexOf('/')+1), pngName=n=>n.replace(IMGIN,'')+'.png';
async function zlibz(d){ return pipe(d,CompressionStream,'deflate'); }
async function encodePNG(rgba,w,h){
  let opaque=true; for(let i=3;i<rgba.length;i+=4) if(rgba[i]!==255){opaque=false;break}
  const bpp=opaque?3:4, raw=new Uint8Array((w*bpp+1)*h);
  for(let y=0;y<h;y++){ const o=y*(w*bpp+1); raw[o]=1; let pr=0,pg=0,pb=0,pa=0;
    for(let x=0;x<w;x++){ const s=(y*w+x)*4, d=o+1+x*bpp; raw[d]=(rgba[s]-pr)&255; raw[d+1]=(rgba[s+1]-pg)&255; raw[d+2]=(rgba[s+2]-pb)&255; if(!opaque) raw[d+3]=(rgba[s+3]-pa)&255; pr=rgba[s];pg=rgba[s+1];pb=rgba[s+2];pa=rgba[s+3]; } }
  const z=await zlibz(raw), chunks=[];
  const u32=v=>[v>>>24,v>>16&255,v>>8&255,v&255];
  const chunk=(t,d)=>{ const tb=te.encode(t), body=new Uint8Array(4+d.length); body.set(tb); body.set(d,4); const c=new Uint8Array(12+d.length); c.set(u32(d.length)); c.set(body,4); c.set(u32(crc32(body)),8+d.length); chunks.push(c); };
  chunk('IHDR',new Uint8Array([...u32(w),...u32(h),8,opaque?2:6,0,0,0])); chunk('IDAT',z); chunk('IEND',new Uint8Array(0));
  let n=8; chunks.forEach(c=>n+=c.length); const out=new Uint8Array(n); out.set([137,80,78,71,13,10,26,10]); let p=8; chunks.forEach(c=>{out.set(c,p);p+=c.length}); return out;
}
async function toPNG(bytes,name,opts){
  if(/\.ast$/i.test(name)){ const r=astDecode(bytes,opts.flip); return {png:await encodePNG(r.rgba,r.w,r.h),note:(r.layers>1?' [array de '+r.layers+' camadas: só a 1ª]':'')+(r.bad?' ['+r.bad+' bloco(s) inválido(s)]':'')}; }
  if(bytes[0]===68&&bytes[1]===68&&bytes[2]===83&&bytes[3]===32){ const d=AST.parseDDS(bytes); return {png:await encodePNG(AST.ddsDecode(d,0),d.width,d.height),note:d.arr>1?' [array: só a 1ª camada]':''}; }
  const im=await AST.decodeImage(bytes); return {png:await encodePNG(im.rgba,im.w,im.h),note:''};
}
async function convertZip(zipBytes,opts={},log=()=>{},progress=()=>{}){
  opts=Object.assign({flip:true,rewriteAll:true},opts);
  const list=readZip(zipBytes), out=[], converted=new Set(), convBase=new Set(), kept=new Set(); let ok=0,fail=0,refs=0,done=0;
  const imgs=list.filter(e=>!e.dir&&IMGIN.test(e.name)); const existing=new Set(list.map(e=>e.name.toLowerCase()));
  const results=new Map();
  for(const e of imgs){
    const pn=pngName(e.name), key=pn.toLowerCase();
    if(existing.has(key)||converted.has(key)){ log('IGNORADO  '+e.name+': já existe '+base(pn)); convBase.add(base(e.name).toLowerCase()); if(/\.dds$/i.test(e.name)) results.set(e.name,{remove:true}); else kept.add(e.name.toLowerCase()); continue; }
    try{ const data=await entryData(zipBytes,e), r=await toPNG(data,base(e.name),opts); results.set(e.name,{name:pn,data:r.png}); converted.add(key); convBase.add(base(e.name).toLowerCase()); ok++; log('OK  '+e.name+' → '+base(pn)+r.note); }
    catch(x){ fail++; kept.add(e.name.toLowerCase()); log('AVISO  '+e.name+': não foi possível converter; DDS original mantido. '+x.message); }
    progress(++done/Math.max(1,imgs.length)); await new Promise(r=>setTimeout(r));
  }
  for(const e of list){ const meta={time:e.time,date:e.date};
    if(e.dir){ out.push({name:e.name,data:new Uint8Array(0),...meta}); continue; }
    if(results.has(e.name)){ const r=results.get(e.name); if(!r.remove) out.push({name:r.name,data:r.data,...meta}); continue; }
    const data=await entryData(zipBytes,e);
    if(TXT.test(e.name)){ const t=td.decode(data); let c=0;
      const nt=t.replace(REFIN,(m,x,off)=>{ const st=Math.max(t.lastIndexOf('"',off),t.lastIndexOf("'",off),t.lastIndexOf('>',off))+1, ref=t.slice(st,off+m.length).toLowerCase();
        if(!convBase.has(base(ref).toLowerCase())) return m; c++; return '.png'; });
      if(c){ refs+=c; log('REF  '+e.name+': '+c+' referência(s) → .png'); out.push({name:e.name,data:te.encode(nt),...meta}); continue; } }
    out.push({name:e.name,data,...meta}); }
  return {zip:await writeZip(out),converted:ok,failed:fail,refs};
}

return {convertZip,astDecode,encodePNG,toPNG};
})();

// ===== Worker orchestration =====
const enc=new TextEncoder(),dec=new TextDecoder();
const log=[]; const say=s=>log.push(s); const progress=(label,value)=>postMessage({type:'progress',label,value});
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

async function processZip(buffer,name,format){
 let zip=await JSZip.loadAsync(buffer); const files=new Map(), original=[];
 zip.forEach((p,f)=>{if(!f.dir&&!p.startsWith('__MACOSX/')&&!/[.](DS_Store|swatch|psd|tmp)$/i.test(p)&&!p.endsWith('Thumbs.db'))original.push(p)});
 const looksLikeMap=original.some(p=>/(^|[/])(maps?[/]|map(?:01|02)?[.](?:i3d|xml)$|defaultItems[.]xml$|farmlands[.]xml$|densityMap[^/]*[.]xml$)/i.test(p));
 if(!looksLikeMap){zip=null;throw new Error('Este arquivo não parece ser um mapa FS19. Envie o ZIP original do mapa.');}
 let top=''; if(!original.includes('modDesc.xml')){const roots=new Set(original.map(p=>p.split('/')[0]));if(roots.size===1&&original.every(p=>p.includes('/')))top=[...roots][0]+'/';}
 for(const p of original){const f=zip.file(p);if(f)files.set(p,await f.async('uint8array'));}
 zip=null; await new Promise(r=>setTimeout(r,0));
 // Localiza o modDesc original para a análise da lista de itens da loja.
 const modDescPath=files.has('modDesc.xml')?'modDesc.xml':(top?top+'modDesc.xml':null);
 const modRoot=modDescPath&&modDescPath.includes('/')?modDescPath.slice(0,modDescPath.lastIndexOf('/')+1):'';
 const changed=new Set(); let wav=0,xmlFix=0;
 progress('Analisando arquivos ZIP…',.08);
 for(const [p,d] of files){if(!/\.xml$/i.test(p))continue;let s=dec.decode(d),old=s;
  s=s.replace(/(\bfile=")([^"$][^"]*)\.wav"/g,(m,a,b)=>files.has(b+'.ogg')?(wav++,a+b+'.ogg"'):m);
  const m=s.match(/(<\/([A-Za-z0-9_]+)>)\s*<\/\2>\s*$/);if(m){const q=m[2],op=(s.match(new RegExp('<'+q+'[\\s>/]','g'))||[]).length,cl=(s.match(new RegExp('</'+q+'>','g'))||[]).length;if(cl===op+1){s=s.replace(/(<\/([A-Za-z0-9_]+)>)\s*<\/\2>\s*$/,'$1');xmlFix++;}}
  if(s!==old){files.set(p,enc.encode(s));changed.add(p);}}
 if(wav)say('• '+wav+' referência(s) WAV ajustadas para OGG');if(xmlFix)say('• '+xmlFix+' XML(s) com fechamento duplicado corrigido');
 if(format==='png'||format==='ast'){
  progress(format==='png'?'Convertendo texturas para PNG…':'Convertendo texturas para AST…',.18);
  let temp=new JSZip();for(const [p,d] of files)temp.file(p,d);
  let packed=await temp.generateAsync({type:'uint8array',compression:'STORE'});
  temp=null;
  // O ZIP temporário já contém todos os arquivos. Liberar o Map evita manter
  // uma segunda cópia descompactada inteira durante a conversão das texturas.
  files.clear();
  await new Promise(r=>setTimeout(r,0));
  const engineLog=[];const cb=(m)=>engineLog.push(String(m));
  let converted;
  if(format==='png'){
   if(typeof PNGJS==='undefined'||!PNGJS.convertZip)throw new Error('Motor PNG não foi carregado corretamente.');
   converted=await PNGJS.convertZip(packed,{flip:true,rewriteAll:true},cb,v=>progress('PNG: '+Math.round(v*100)+'%',.2+v*.42));
  }else{
   if(typeof AST==='undefined'||!AST.convertZip)throw new Error('Motor AST não foi carregado corretamente.');
   converted=await AST.convertZip(packed,{scale:.5,flip:true,skipModDesc:false},cb,v=>progress('AST: '+Math.round(v*100)+'%',.2+v*.42));
  }
  packed=null; await new Promise(r=>setTimeout(r,0));
  let outZip=await JSZip.loadAsync(converted.zip);files.clear();const names=[];outZip.forEach((p,f)=>{if(!f.dir)names.push(p)});for(const p of names)files.set(p,await outZip.file(p).async('uint8array'));
  outZip=null; await new Promise(r=>setTimeout(r,0));
  changed.clear();for(const p of names)if(!original.includes(p)||!files.has(p))changed.add(p);
  say('• Motor '+format.toUpperCase()+': '+converted.converted+' textura(s) convertida(s), '+converted.failed+' falha(s), '+converted.refs+' referência(s) atualizada(s)');
  engineLog.slice(0,100).forEach(say);
  converted=null; await new Promise(r=>setTimeout(r,0));
 }
 progress('Analisando veículos e loja…',.68);
 const mapFiles=original.filter(p=>/(^|\/)(map|map01|map02)\.(i3d|xml)$/i.test(p)||/(^|\/)maps?\//i.test(p)||/(^|\/)(defaultItems|farmlands|densityMap|mapUS|mapDE)\.xml$/i.test(p));
 const isMap=mapFiles.length>0;
 const vehicles=[...files].filter(([p,d])=>/\.xml$/i.test(p)&&!/^modDesc\.xml$/i.test(p)&&/<vehicle[\s>]/i.test(dec.decode(d))&&/<storeData>/i.test(dec.decode(d))).map(x=>x[0]).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const implement=/trailer|plow|cultivator|sowingMachine|sprayer|spreader|mower|baler|tedder|windrower|forageWagon|mixerWagon|manure|fertilizer|cutter|header|frontloader|shovel|roller|weeder|augerWagon|bale|loader|implement/i;
 let type='Conteúdo não identificado';if(isMap&&vehicles.length)type='Pacote de mapa e veículos';else if(isMap)type='Mapa';else if(vehicles.length>1)type='Pacote de mods';else if(vehicles.length===1){const s=dec.decode(files.get(vehicles[0])),m=s.match(/<vehicle[^>]*\btype="([^"]+)"/);type=m&&implement.test(m[1])?'Implemento':'Veículo';}
 const nameRx=/(<storeData>\s*<(?:name|n)>\s*(?:<en>)?)([^<]+)/;const counts={};for(const p of vehicles){const m=dec.decode(files.get(p)).match(nameRx);if(m){const k=m[2].trim();counts[k]=(counts[k]||0)+1;}}
 let dup=0;for(const p of vehicles){const s=dec.decode(files.get(p)),m=s.match(nameRx);if(m&&counts[m[2].trim()]>1){dup++;files.set(p,enc.encode(s.replace(nameRx,(x,a,t)=>a+t.trim()+' ['+p.replace(/\.xml$/i,'')+']')));}}
 if(dup)say('• '+dup+' nomes repetidos ajustados para diferenciar itens da loja');
 let md=modDescPath&&files.has(modDescPath)?dec.decode(files.get(modDescPath)):null;
 const storeItems=vehicles.map(p=>'<storeItem xmlFilename="'+(p.startsWith(modRoot)?p.slice(modRoot.length):p)+'"/>').join('\n        ');
 if(md){const block='<storeItems>\n        '+storeItems+'\n    </storeItems>';if(/<storeItems>[\s\S]*?<\/storeItems>/i.test(md))md=md.replace(/<storeItems>[\s\S]*?<\/storeItems>/i,block);else if(!isMap){md=md.replace(/<\/modDesc>/i,'    '+block+'\n</modDesc>');}files.set(modDescPath,enc.encode(md));say('• modDesc.xml: lista de itens da loja sincronizada');}
 else if(vehicles.length&&!isMap){const base=name.replace(/\.zip$/i,'').replace(/^FS19_|^FS20_/i,'');const title=esc(base);md='<?xml version="1.0" encoding="utf-8"?>\n<modDesc descVersion="53">\n <author>Desconhecido</author>\n <version>1.0.0.0</version>\n <title><en>'+title+'</en></title>\n <description><en>'+title+'</en></description>\n <storeItems>\n        '+storeItems+'\n </storeItems>\n</modDesc>';files.set((top||'')+'modDesc.xml',enc.encode(md));say('• modDesc.xml criado com '+vehicles.length+' item(ns)');}
 if(md&&/extraSourceFiles|<specializations>|<vehicleTypes>/.test(md)||[...files.keys()].some(p=>/\.lua$/i.test(p)))say('⚠ O mod contém scripts Lua/especializações; pode exigir adaptação manual.');
  const remainingDDS=[...files.keys()].filter(p=>/\.dds$/i.test(p));if(remainingDDS.length)say('⚠ '+remainingDDS.length+' textura(s) DDS permaneceram no formato original porque não puderam ser convertidas (ex.: '+remainingDDS.slice(0,5).join(', ')+'). O restante do mapa foi processado normalmente.');
 const missing=new Set();const exists=p=>files.has(p)||files.has(p.replace(/\.(png|dds)$/i,'.ast'))||files.has(p.replace(/\.ast$/i,'.png'))||files.has(p.replace(/\.wav$/i,'.ogg'));
 for(const [p,d] of files){if(!/\.(xml|i3d)$/i.test(p))continue;const s=dec.decode(d),dir=/\.i3d$/i.test(p)&&p.includes('/')?p.slice(0,p.lastIndexOf('/')+1):'';for(const m of s.matchAll(/(?:filename|Filename|xmlFilename|iconFilename|externalShapesFile|externalSoundFile|file)="([^"]+)"|<(?:filename|image)>([^<]+)</g)){const r=(m[1]||m[2]).trim();if(!r||r==='-'||r[0]==='$')continue;const st=[];for(const x of (dir+r).split('/')){if(x==='..')st.pop();else if(x!=='.')st.push(x);}if(!exists(st.join('/')))missing.add(r);}}
 if(missing.size)say('⚠ '+missing.size+' referência(s) de arquivo não encontradas (ex.: '+[...missing].slice(0,4).join(', ')+')');
 const extensions={};original.forEach(p=>{const e=(p.split('.').pop()||'sem extensão').toLowerCase();extensions[e]=(extensions[e]||0)+1;});
 progress('Compactando pacote final…',.88);
 let output=new JSZip();for(const [p,d] of files)output.file(p,d,{compression:/\.(png|ast|ogg|jpg|jpeg|webp|mp3|mp4|zip|gz|7z|rar)$/i.test(p)?'STORE':'DEFLATE'});
 let mod=name.replace(/\.zip$/i,'').replace(/^FS19_|^FS20_/i,'').replace(/_FSCONVERT$/i,'').replace(/[^A-Za-z0-9_]/g,'_')||'MOD';const outName='FS20_'+mod+'_CONVERSORFS.zip';const data=await output.generateAsync({type:'uint8array',compression:'DEFLATE',compressionOptions:{level:3}},m=>progress('Compactando '+Math.round(m.percent)+'%',.88+m.percent*.0012));
 output=null; files.clear(); await new Promise(r=>setTimeout(r,0));
 const warnings=log.filter(s=>s.startsWith('⚠')).map(s=>s.slice(1).trim());const analysis={type,totalFiles:original.length,totalVehicles:vehicles.length,totalMaps:mapFiles.length,changedFiles:[...changed],files:original,extensions,warnings,operations:log.filter(s=>!s.startsWith('⚠')),remainingDDS};
 return {name:outName,data,log,analysis,engine:format};
}
onmessage=async ev=>{const m=ev.data||{};if(m.type!=='convert')return;try{const result=await processZip(m.buffer,m.name,m.format);postMessage({type:'done',result},[result.data.buffer]);}catch(e){postMessage({type:'error',message:e?.message||String(e)});}};