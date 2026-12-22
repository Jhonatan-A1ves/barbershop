import { z } from 'zod';
import { isValidCpf, isValidPhone, parseBirthDate } from './identity.ts';

export const cpfField = z.string().refine(isValidCpf, 'Confira o CPF: os números não formam um CPF válido.');
export const phoneField = z.string().refine(isValidPhone, 'Informe um celular com DDD, como (65) 90000-0000.');
export const birthField = z.string().refine((v) => v === '' || parseBirthDate(v) !== null, 'Use o formato dia/mês/ano.');

export const signupSchema = z.object({
  name: z.string().trim().min(5, 'Informe nome e sobrenome.').max(120),
  cpf: cpfField,
  phone: phoneField,
  birth: birthField,
  terms: z.boolean().refine(Boolean, 'Aceite os termos para continuar.'),
});
export type SignupForm = z.infer<typeof signupSchema>;
