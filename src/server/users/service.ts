import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";

export const passwordSchema = z
  .string()
  .min(10, "パスワードは10文字以上にしてください")
  .max(100)
  .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), "パスワードには英字と数字を含めてください");

export const userCreateSchema = z.object({
  name: z.string().trim().min(1, "氏名を入力してください").max(50),
  email: z.string().trim().toLowerCase().email("メールアドレスの形式が正しくありません").max(200),
  role: z.enum(["ADMIN", "OPERATOR", "VIEWER"]),
  password: passwordSchema,
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  role: z.enum(["ADMIN", "OPERATOR", "VIEWER"]).optional(),
  isActive: z.boolean().optional(),
  password: passwordSchema.optional(),
});

const PUBLIC_FIELDS = { id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true, createdAt: true } as const;

export function listUsers() {
  return prisma.user.findMany({ select: PUBLIC_FIELDS, orderBy: { createdAt: "asc" } });
}

export async function createUser(input: z.infer<typeof userCreateSchema>) {
  const exists = await prisma.user.findUnique({ where: { email: input.email } });
  if (exists) throw new ConflictError("このメールアドレスは既に登録されています。");
  const passwordHash = await bcrypt.hash(input.password, 12);
  return prisma.user.create({ data: { name: input.name, email: input.email, role: input.role, passwordHash }, select: PUBLIC_FIELDS });
}

export async function updateUser(id: string, input: z.infer<typeof userUpdateSchema>, actorId: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new NotFoundError("ユーザーが見つかりません。");
  if (id === actorId && ((input.role && input.role !== "ADMIN") || input.isActive === false)) {
    throw new ConflictError("自分自身の権限変更・無効化はできません。");
  }
  if (user.role === "ADMIN" && ((input.role && input.role !== "ADMIN") || input.isActive === false)) {
    const admins = await prisma.user.count({ where: { role: "ADMIN", isActive: true } });
    if (admins <= 1) throw new ConflictError("有効な管理者が1人以上必要です。");
  }
  const { password, ...rest } = input;
  return prisma.user.update({
    where: { id },
    data: { ...rest, ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}) },
    select: PUBLIC_FIELDS,
  });
}
