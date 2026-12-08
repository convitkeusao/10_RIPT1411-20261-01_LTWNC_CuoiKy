import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PrismaClient,
  type TaskPriority,
} from '../src/generated/prisma/client.js';
import { kanbanTemplates } from '../src/modules/boards/kanban-templates.js';

const demoProjectId = '234a1d01-bc73-4a21-9a3b-8f5095f7892e';
const demoAccounts = [
  { email: 'owner@teamflowx.test', fullName: 'Demo Owner', role: 'OWNER' },
  { email: 'member@teamflowx.test', fullName: 'Demo Member', role: 'MEMBER' },
  { email: 'viewer@teamflowx.test', fullName: 'Demo Viewer', role: 'VIEWER' },
] as const;

const demoTasks = {
  backlog: { title: 'Thu thập phản hồi từ người dùng', priority: 'LOW' },
  todo: { title: 'Soạn kịch bản trình diễn', priority: 'MEDIUM' },
  progress: { title: 'Kiểm tra phân quyền dự án', priority: 'HIGH' },
  review: { title: 'Duyệt hướng dẫn cài đặt', priority: 'MEDIUM' },
  done: { title: 'Khởi tạo bảng Kanban', priority: 'LOW' },
} satisfies Record<
  (typeof kanbanTemplates.software)[number]['status'],
  { title: string; priority: TaskPriority }
>;

async function seed(prisma: PrismaClient) {
  return prisma.$transaction(
    async (tx) => {
      // Serialize concurrent runs, including the first run before the project exists.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${demoProjectId}::text))`;
      const existing = await tx.group.findUnique({
        where: { id: demoProjectId },
        select: { id: true },
      });
      if (existing) return false;

      const memberships = [];
      for (const { email, fullName, role } of demoAccounts) {
        const user = await tx.user.upsert({
          where: { email },
          create: { email, fullName },
          update: {},
          select: { id: true },
        });
        memberships.push({ userId: user.id, role });
      }
      const [owner, member] = memberships;
      const dueDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

      await tx.group.create({
        data: {
          id: demoProjectId,
          name: 'TeamflowX Demo',
          description: 'Dự án mẫu để thử vai trò và quy trình Kanban.',
          requireTaskReview: true,
          memberships: { create: memberships },
          boards: {
            create: {
              name: 'Kanban',
              createdBy: owner.userId,
              columns: {
                create: kanbanTemplates.software.map((column, position) => ({
                  ...column,
                  position,
                  tasks: {
                    create: {
                      ...demoTasks[column.status],
                      position: 0,
                      createdBy: owner.userId,
                      assigneeId: member.userId,
                      dueDate: column.status === 'progress' ? dueDate : null,
                      reviewPending: column.status === 'review',
                      isCompleted: column.status === 'done',
                    },
                  },
                })),
              },
            },
          },
        },
      });
      return true;
    },
    { isolationLevel: 'ReadCommitted' },
  );
}

async function main() {
  const { NODE_ENV, DATABASE_URL } = process.env;
  if (NODE_ENV !== 'development' && NODE_ENV !== 'test') {
    throw new Error('Chỉ chạy seed với NODE_ENV=development hoặc test.');
  }
  if (!DATABASE_URL) {
    throw new Error('Cần cấu hình DATABASE_URL cho database phát triển.');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: DATABASE_URL }),
  });
  try {
    const created = await seed(prisma);
    console.log(created ? 'Đã tạo dự án TeamflowX Demo.' : 'Dự án demo đã có.');
    console.table(demoAccounts);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
