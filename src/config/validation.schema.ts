import Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),
  API_PREFIX: Joi.string().default('api/v1'),
  FRONTEND_ORIGIN: Joi.string().default('http://localhost:3000'),
  DATABASE_URL: Joi.string().required(),
  POISKINO_API_BASE_URL: Joi.string().uri().default('https://api.poiskkino.dev'),
  POISKINO_API_KEY: Joi.string().allow('').default(''),
});
