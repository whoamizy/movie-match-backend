import Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),
  API_PREFIX: Joi.string().default('api/v1'),
  FRONTEND_ORIGIN: Joi.string().default('http://localhost:3000'),
  DATABASE_URL: Joi.string().required(),
  TMDB_API_BASE_URL: Joi.string().uri().default('https://api.themoviedb.org'),
  TMDB_ACCESS_TOKEN: Joi.string().allow('').default(''),
  TMDB_LANGUAGE: Joi.string().default('ru-RU'),
});
