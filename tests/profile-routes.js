// gemeinsame Mock-Routen für das Hüter-Profil (Test + Sichtprüfung)
module.exports = (res, ok) => [
    [/Profile\/4611686018400000077\/\?components=100,200,204,205,900/, () => res(ok({
        profile: { data: { userInfo: { bungieGlobalDisplayName: 'Ikora', bungieGlobalDisplayNameCode: 42 }, currentGuardianRank: 8, lifetimeHighestGuardianRank: 10, dateLastPlayed: '2026-11-27T09:00:00Z' } },
        characters: { data: {
            w: { characterId: 'w', classType: 2, classHash: 1, raceHash: 2, light: 2015, dateLastPlayed: '2026-11-27T09:00:00Z', minutesPlayedTotal: '6000', emblemPath: '/e2.png', emblemBackgroundPath: '/bg2.png' },
            h: { characterId: 'h', classType: 1, classHash: 1, raceHash: 2, light: 1990, dateLastPlayed: '2026-10-01T09:00:00Z', minutesPlayedTotal: '1200', emblemPath: '/e1.png', emblemBackgroundPath: '/bg1.png' } } },
        characterActivities: { data: { w: { currentActivityHash: 0 } } },
        characterEquipment: { data: { w: { items: [{ itemHash: 100, bucketHash: 953998645 }, { itemHash: 102, bucketHash: 1498876634 }, { itemHash: 999, bucketHash: 4274335291 }] }, h: { items: [] } } },
        profileRecords: { data: { activeScore: 12345, lifetimeScore: 67890 } } }))],
    [/GetMembershipsById\/4611686018400000077\/3/, () => res(ok({ bungieNetUser: { membershipId: '77', displayName: 'Ikora', about: 'Vorhut-Hexenmeisterin.\nForscht gern.', statusText: 'Im Turm', profilePicturePath: '/pp.png', firstAccess: '2017-09-06' } }))],
    [/GroupV2\/User\/3\/4611686018400000077/, () => res(ok({ results: [{ group: { groupId: '555', name: 'Die Vorhut', motto: 'Licht voraus', memberCount: 42 } }] }))],
    [/Account\/4611686018400000077\/Stats/, () => res(ok({ mergedAllCharacters: { results: { allPvE: { allTime: { kills: { basic: { displayValue: '120.000' } }, activitiesCleared: { basic: { displayValue: '3.400' } } } }, allPvP: { allTime: { killsDeathsRatio: { basic: { displayValue: '1,42' } } } } } } }))],
];
