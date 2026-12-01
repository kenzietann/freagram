/**
 * Lets Jest compile the API the way the real build does: with the Swagger
 * compiler plugin, which derives the OpenAPI schemas from the DTO classes.
 * Without it the document built in tests would have empty schemas, and the
 * tests could not check what /api/docs actually says.
 *
 * Keep the options identical to those in webpack.config.js.
 */
const plugin = require('@nestjs/swagger/plugin');

const OPTIONS = {
  dtoFileNameSuffix: ['dto.ts', '.models.ts'],
  classValidatorShim: true,
  introspectComments: true,
  controllerKeyOfComment: 'description',
};

module.exports = {
  name: 'freagram-nestjs-swagger',
  // Bump when OPTIONS change, so that ts-jest's cache is invalidated.
  version: 1,
  factory: (compiler) => plugin.before(OPTIONS, compiler.program),
};
