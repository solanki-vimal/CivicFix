// One-time, idempotent migration from Issue.upvotes arrays to IssueVote docs.
// Run with the old application stopped, before starting the version that uses
// IssueVote: node scripts/migrateIssueVotes.js

require('dotenv').config();

const mongoose = require('mongoose');
const IssueVote = require('../models/IssueVote');

const migrate = async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required');

  await mongoose.connect(process.env.MONGO_URI);
  await IssueVote.init(); // ensure the unique issue/user index exists before copying

  const issues = mongoose.connection.collection('issues');
  const cursor = issues.find({
    $or: [{ upvotes: { $type: 'array' } }, { upvoteCount: { $exists: false } }],
  });

  let migratedIssues = 0;
  let migratedVotes = 0;

  for await (const issue of cursor) {
    const voterIds = Array.isArray(issue.upvotes)
      ? [...new Set(issue.upvotes.map((id) => String(id)))]
      : [];
    const userIds = voterIds.map((id) => {
      if (!mongoose.isValidObjectId(id)) {
        throw new Error(`Issue ${issue._id} contains an invalid voter ID`);
      }
      return new mongoose.Types.ObjectId(id);
    });

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        if (userIds.length) {
          await IssueVote.bulkWrite(
            userIds.map((userId) => ({
              updateOne: {
                filter: { issue: issue._id, user: userId },
                update: { $setOnInsert: { issue: issue._id, user: userId } },
                upsert: true,
              },
            })),
            { session, ordered: false }
          );
        }

        const upvoteCount = await IssueVote.countDocuments({ issue: issue._id }).session(session);
        await issues.updateOne(
          { _id: issue._id },
          { $set: { upvoteCount }, $unset: { upvotes: '' } },
          { session }
        );

      });
      migratedIssues += 1;
      migratedVotes += userIds.length;
    } finally {
      await session.endSession();
    }
  }

  console.log(`Vote migration complete: ${migratedIssues} issues, ${migratedVotes} legacy votes processed.`);
};

migrate()
  .catch((error) => {
    const message = String(error.message || error).replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[connection string]');
    console.error(`Vote migration failed: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
