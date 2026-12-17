/* Ponto de entrada em Node: const { convertShapes } = require('./shapes10to7') */
for (const m of ['keytable', 'container', 'shape', 'scene', 'converter', 'mod', 'zip']) require('./src/' + m + '.js');
module.exports = globalThis.Shapes10to7;
