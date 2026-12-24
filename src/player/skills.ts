const KEY = 'meetTheOttomans.skills.v1';

export class BattleSkills {
    xp = 0;
    assault = 0;
    guard = 0;
    private persistent = false;

    static load() {
        const skills = new BattleSkills();
        skills.persistent = true;
        try {
            const data = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
            if (!data || !Number.isSafeInteger(data.xp) || data.xp < 0) return skills;
            skills.xp = data.xp;
            if ([data.assault, data.guard].every(rank => [0, 1, 2].includes(rank))
                && data.assault + data.guard <= skills.level - 1) {
                skills.assault = data.assault;
                skills.guard = data.guard;
            }
        } catch {
            // Storage can be unavailable in private browsing.
        }
        return skills;
    }

    private save() {
        if (!this.persistent) return;
        const { xp, assault, guard } = this;
        try {
            window.localStorage.setItem(KEY, JSON.stringify({ xp, assault, guard }));
        } catch {
            // The shared in-memory profile still survives map changes.
        }
    }

    get level() {
        return 1 + Math.floor(this.xp / 100);
    }

    get points() {
        return Math.min(4, this.level - 1) - this.assault - this.guard;
    }

    earnKill() {
        this.xp += 20;
        this.save();
    }

    train(branch: 'assault' | 'guard') {
        if (this.points < 1 || this[branch] >= 2) return false;
        this[branch]++;
        this.save();
        return true;
    }
}

export const campaignSkills = BattleSkills.load();
