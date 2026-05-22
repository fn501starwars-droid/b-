import { prisma } from "@/lib/prisma";
import { executeCommentAnalysis } from "@/lib/comment-analysis";

const runId = process.argv[2];

async function main() {
  if (!runId) throw new Error("缺少评论分析任务 ID");
  await executeCommentAnalysis(runId);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
