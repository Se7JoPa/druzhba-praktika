import { BadRequestException } from '@nestjs/common';
import Joi from 'joi';

const name = Joi.string().trim().max(100).required();
const optionalText = (limit: number) => Joi.string().trim().max(limit).empty('').allow(null).default(null);
const comment = optionalText(500);
const maxId = 2_147_483_647;

const dictionaries = {
  warehouses: {
    fields: ['name', 'code', 'address', 'comment'],
    schema: Joi.object({
      name,
      code: Joi.string().trim().uppercase().max(24).required(),
      address: optionalText(200),
      comment,
    }),
    duplicateMessage: 'Склад с таким кодом уже есть.',
  },
  categories: {
    fields: ['name', 'parent_id', 'comment'],
    schema: Joi.object({
      name,
      parent_id: Joi.number().integer().min(1).max(maxId).allow(null).default(null),
      comment,
    }),
    duplicateMessage: 'В этой ветке уже есть категория с таким названием.',
  },
  units: {
    fields: ['name', 'symbol', 'comment'],
    schema: Joi.object({
      name,
      symbol: Joi.string().trim().max(16).required(),
      comment,
    }),
    duplicateMessage: 'Единица с таким обозначением уже есть.',
  },
};

export type Dictionary = keyof typeof dictionaries;
export type FieldValues = Record<string, string | number | null>;

const labels: Record<string, string> = {
  name: 'Название',
  code: 'Код',
  address: 'Адрес',
  comment: 'Комментарий',
  parent_id: 'Родительская категория',
  symbol: 'Обозначение',
};

export function getDictionary(value: string): Dictionary {
  if (!Object.hasOwn(dictionaries, value)) {
    throw new BadRequestException('Указан неизвестный справочник.');
  }
  return value as Dictionary;
}

export function dictionaryConfig(dictionary: Dictionary) {
  return dictionaries[dictionary];
}

export function parseId(value: number) {
  if (!Number.isInteger(value) || value < 1 || value > maxId) {
    throw new BadRequestException('Неверный номер записи.');
  }
  return value;
}

export function validateFields(dictionary: Dictionary, input: unknown): FieldValues {
  const { value, error } = dictionaries[dictionary].schema.required().validate(input, {
    messages: {
      'any.required': '{{#label}} — обязательное поле.',
      'string.empty': '{{#label}} — обязательное поле.',
      'string.max': '{{#label}} — максимум {{#limit}} символов.',
      'object.unknown': 'Неизвестное поле {{#label}}.',
    },
  });
  if (error) {
    const field = error.details[0].path[0];
    const label = labels[String(field)];
    const message = label
      ? error.message.replace(`"${field}"`, label)
      : 'Проверьте поля записи.';
    throw new BadRequestException(message);
  }
  return value;
}
