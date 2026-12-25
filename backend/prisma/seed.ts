import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
  const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!';
  const adminName = process.env.ADMIN_NAME || 'Match Admin';

  const adminHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: adminEmail.toLowerCase() },
    update: { name: adminName, role: 'admin' },
    create: {
      email: adminEmail.toLowerCase(),
      passwordHash: adminHash,
      name: adminName,
      role: 'admin',
    },
  });

  const fanSeed = [
    { email: 'arjun@krikbuzz.live', name: 'Arjun Sharma', password: 'FanPassword123!' },
    { email: 'priya@krikbuzz.live', name: 'Priya Nair', password: 'FanPassword123!' },
    { email: 'rohan@krikbuzz.live', name: 'Rohan Kulkarni', password: 'FanPassword123!' },
    { email: 'ananya@krikbuzz.live', name: 'Ananya Verma', password: 'FanPassword123!' },
    { email: 'vikram@krikbuzz.live', name: 'Vikram Patel', password: 'FanPassword123!' },
  ];

  const fanUsers = [];
  for (const fan of fanSeed) {
    const hash = await bcrypt.hash(fan.password, 10);
    const user = await prisma.user.upsert({
      where: { email: fan.email },
      update: { name: fan.name },
      create: {
        email: fan.email,
        passwordHash: hash,
        name: fan.name,
        role: 'fan',
      },
    });
    fanUsers.push(user);
  }

  // Upsert the always-live demo match
  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {
      status: 'LIVE',
      isDemo: true,
    },
    create: {
      id: 'demo',
      title: 'India vs Australia — T20 Championship',
      shortTitle: 'IND vs AUS',
      venue: 'Narendra Modi Stadium, Ahmedabad',
      format: 'T20',
      status: 'LIVE',
      teamA: 'India',
      teamACode: 'IND',
      teamAColor: '#3B82F6',
      teamB: 'Australia',
      teamBCode: 'AUS',
      teamBColor: '#FACC15',
      totalOvers: 20,
      currentInnings: 1,
      lastSeq: 0,
      isDemo: true,
      tossInfo: 'India won the toss and elected to bat first',
      statusText: 'India batting — Live ball-by-ball action',
    },
  });

  // Ensure an upcoming match exists for empty/upcoming section
  const upcomingStart = new Date(Date.now() + 1000 * 60 * 60 * 24 * 2);
  await prisma.match.upsert({
    where: { id: 'ind-eng-2' },
    update: {},
    create: {
      id: 'ind-eng-2',
      title: 'India vs England — 2nd T20I',
      shortTitle: 'IND vs ENG',
      venue: 'Wankhede Stadium, Mumbai',
      format: 'T20',
      status: 'UPCOMING',
      teamA: 'India',
      teamACode: 'IND',
      teamAColor: '#3B82F6',
      teamB: 'England',
      teamBCode: 'ENG',
      teamBColor: '#EF4444',
      totalOvers: 20,
      currentInnings: 1,
      lastSeq: 0,
      isDemo: false,
      tossInfo: 'Toss 30 minutes before start',
      statusText: 'Upcoming match',
      startTime: upcomingStart,
    },
  });

  // Seed innings 1 for demo match if missing
  await prisma.innings.upsert({
    where: { matchId_number: { matchId: 'demo', number: 1 } },
    update: {},
    create: {
      matchId: 'demo',
      number: 1,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      status: 'IN_PROGRESS',
    },
  });

  // Seed initial 2 overs (12 legal deliveries) only when demo match has no balls yet
  const existingBalls = await prisma.ball.count({ where: { matchId: 'demo' } });
  if (existingBalls === 0) {
    const initialDeliveries = [
      { seq: 1, over: 1, ball: 1, batter: 'R. Sharma', bowler: 'M. Starc', runs: 0, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Dot ball. Good length delivery outside off, left alone safely.' },
      { seq: 2, over: 1, ball: 2, batter: 'R. Sharma', bowler: 'M. Starc', runs: 4, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'That is a boundary! Four runs added to the total.' },
      { seq: 3, over: 1, ball: 3, batter: 'R. Sharma', bowler: 'M. Starc', runs: 1, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Single taken, nudged into the leg side.' },
      { seq: 4, over: 1, ball: 4, batter: 'Y. Jaiswal', bowler: 'M. Starc', runs: 0, extras: 1, extraType: 'wide', wicket: false, isLegal: false, commentary: 'Wide ball! 1 extra run added to the total.' },
      { seq: 5, over: 1, ball: 4, batter: 'Y. Jaiswal', bowler: 'M. Starc', runs: 2, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Two runs taken through the gap.' },
      { seq: 6, over: 1, ball: 5, batter: 'Y. Jaiswal', bowler: 'M. Starc', runs: 0, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Dot ball. Defended back toward the bowler.' },
      { seq: 7, over: 1, ball: 6, batter: 'Y. Jaiswal', bowler: 'M. Starc', runs: 1, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Single taken to end the over.' },
      { seq: 8, over: 2, ball: 1, batter: 'Y. Jaiswal', bowler: 'J. Hazlewood', runs: 6, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Six runs! Cleared the boundary rope.' },
      { seq: 9, over: 2, ball: 2, batter: 'Y. Jaiswal', bowler: 'J. Hazlewood', runs: 0, extras: 0, extraType: null, wicket: true, isLegal: true, commentary: 'Wicket! Y. Jaiswal is dismissed (caught).' },
      { seq: 10, over: 2, ball: 3, batter: 'V. Kohli', bowler: 'J. Hazlewood', runs: 0, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Dot ball. Solid defence from the new batter.' },
      { seq: 11, over: 2, ball: 4, batter: 'V. Kohli', bowler: 'J. Hazlewood', runs: 4, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'That is a boundary! Four runs added to the total.' },
      { seq: 12, over: 2, ball: 5, batter: 'V. Kohli', bowler: 'J. Hazlewood', runs: 1, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Single taken, strike rotated.' },
      { seq: 13, over: 2, ball: 6, batter: 'R. Sharma', bowler: 'J. Hazlewood', runs: 0, extras: 0, extraType: null, wicket: false, isLegal: true, commentary: 'Dot ball. Tight finish to over 2.' },
    ];

    const baseTime = Date.now() - initialDeliveries.length * 3000;
    for (const d of initialDeliveries) {
      const totalRuns = d.runs + d.extras;
      const created = await prisma.ball.create({
        data: {
          matchId: 'demo',
          inningsNumber: 1,
          seq: d.seq,
          over: d.over,
          ball: d.ball,
          batter: d.batter,
          bowler: d.bowler,
          runs: d.runs,
          extras: d.extras,
          extraType: d.extraType,
          totalRuns,
          wicket: d.wicket,
          wicketType: d.wicket ? 'caught' : null,
          dismissedBatter: d.wicket ? d.batter : null,
          isLegal: d.isLegal,
          commentary: d.commentary,
          commentarySource: 'fallback',
          timestamp: new Date(baseTime + d.seq * 3000),
        },
      });
      await prisma.commentary.create({
        data: {
          ballId: created.id,
          matchId: 'demo',
          seq: d.seq,
          text: d.commentary,
          source: 'fallback',
          model: 'deterministic-template',
        },
      });
    }

    await prisma.innings.update({
      where: { matchId_number: { matchId: 'demo', number: 1 } },
      data: {
        totalRuns: 20,
        wickets: 1,
        legalBalls: 12,
        extrasWides: 1,
        extrasNoBalls: 0,
      },
    });

    await prisma.match.update({
      where: { id: 'demo' },
      data: { lastSeq: 13 },
    });

    // Seed past predictions and scored results for leaderboard richness
    // Over 1 actual total = 9 runs (bucket: 6-10)
    // Over 2 actual total = 11 runs (bucket: 11+)
    const seedPredictions = [
      { user: fanUsers[0], innings: 1, over: 1, bucket: '6-10', actualRuns: 9, actualBucket: '6-10', points: 10, outcome: 'exact' },
      { user: fanUsers[0], innings: 1, over: 2, bucket: '11+', actualRuns: 11, actualBucket: '11+', points: 10, outcome: 'exact' },
      { user: fanUsers[1], innings: 1, over: 1, bucket: '6-10', actualRuns: 9, actualBucket: '6-10', points: 10, outcome: 'exact' },
      { user: fanUsers[1], innings: 1, over: 2, bucket: '6-10', actualRuns: 11, actualBucket: '11+', points: 3, outcome: 'adjacent' },
      { user: fanUsers[2], innings: 1, over: 1, bucket: '11+', actualRuns: 9, actualBucket: '6-10', points: 3, outcome: 'adjacent' },
      { user: fanUsers[2], innings: 1, over: 2, bucket: '11+', actualRuns: 11, actualBucket: '11+', points: 10, outcome: 'exact' },
      { user: fanUsers[3], innings: 1, over: 1, bucket: '0-5', actualRuns: 9, actualBucket: '6-10', points: 3, outcome: 'adjacent' },
      { user: fanUsers[3], innings: 1, over: 2, bucket: '6-10', actualRuns: 11, actualBucket: '11+', points: 3, outcome: 'adjacent' },
      { user: fanUsers[4], innings: 1, over: 1, bucket: '0-5', actualRuns: 9, actualBucket: '6-10', points: 3, outcome: 'adjacent' },
      { user: fanUsers[4], innings: 1, over: 2, bucket: '0-5', actualRuns: 11, actualBucket: '11+', points: 0, outcome: 'miss' },
    ];

    for (const sp of seedPredictions) {
      const pred = await prisma.prediction.create({
        data: {
          userId: sp.user.id,
          matchId: 'demo',
          innings: sp.innings,
          over: sp.over,
          bucket: sp.bucket,
        },
      });
      await prisma.predictionResult.create({
        data: {
          predictionId: pred.id,
          userId: sp.user.id,
          matchId: 'demo',
          innings: sp.innings,
          over: sp.over,
          predictedBucket: sp.bucket,
          actualBucket: sp.actualBucket,
          actualRuns: sp.actualRuns,
          points: sp.points,
          outcome: sp.outcome,
        },
      });
    }

    // Seed welcoming fan chat messages
    const seedMessages = [
      { user: fanUsers[0], text: 'What a start by India! Boundary in the very first over!' },
      { user: fanUsers[1], text: 'Hazlewood struck back quickly, Kohli at the crease now.' },
      { user: fanUsers[2], text: 'Who else predicted 11+ for Over 2? Calling it early!' },
    ];
    for (let i = 0; i < seedMessages.length; i++) {
      await prisma.chatMessage.create({
        data: {
          matchId: 'demo',
          userId: seedMessages[i].user.id,
          userName: seedMessages[i].user.name,
          text: seedMessages[i].text,
          moderatedStatus: 'approved',
          moderationSource: 'deterministic',
          createdAt: new Date(Date.now() - (seedMessages.length - i) * 15000),
        },
      });
    }
  }

  console.log('Seed completed successfully.');
  console.log(`Admin account ready: ${adminEmail} (password configured via ADMIN_PASSWORD env var)`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
