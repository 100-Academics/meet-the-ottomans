import { Entity, Vec3 } from "playcanvas";
import { npc } from "../npc";
import { PLAYER_MOVE_SPEED } from "../../../player/playerMovementConfig";
import { spawnBeamStrike, spawnDustRing } from "../../../util/vfx";
import { TROOP_WEAPON_STATS } from "./troopWeaponStats";

const HUSSAR_STATS = TROOP_WEAPON_STATS.polishHussar;

export class PolishHussar extends npc {
	private chargeSpeed = PLAYER_MOVE_SPEED * 2.5;
	private chargeDurationSeconds = HUSSAR_STATS.chargeDurationSeconds;
	private chargeCooldownSeconds = HUSSAR_STATS.chargeCooldownSeconds;
	private chargeRange = HUSSAR_STATS.chargeRange;
	private chargeDamage = HUSSAR_STATS.chargeDamage;
	private chargeHitRadius = HUSSAR_STATS.chargeHitRadius;
	
	private meleeDamage = HUSSAR_STATS.meleeDamage;
	private meleeRange = HUSSAR_STATS.meleeRange;
	private meleeCooldownSeconds = HUSSAR_STATS.meleeCooldownSeconds;

	private isCharging = false;
	private chargeDirection: Vec3 | null = null;
	private chargeEndTime = 0;
	private chargeHasHit = false;
	private nextChargeAtSeconds = 0;
	private nextMeleeAtSeconds = 0;

	constructor(id: number, modelEntity: Entity = new Entity("polishHussar")) {
		super(id, 'foe', 100, modelEntity);
		this.aiConfig.chaseMoveSpeed = PLAYER_MOVE_SPEED * 1.1;
		this.aiConfig.idleMoveSpeed = PLAYER_MOVE_SPEED * 0.8;
		this.setFacingYawOffsetDegrees(0);
	}

	override updateCombatAI(
		deltaTime: number,
		currentTimeSeconds: number,
		allNpcs: npc[],
		onNpcAttack?: (attacker: npc, target: npc, damage: number) => void,
		playerEntity?: Entity | null,
		onPlayerAttack?: (attacker: npc, damage: number) => void
	): void {
		if (!this.isAlive() || !playerEntity) {
			super.updateCombatAI(deltaTime, currentTimeSeconds, allNpcs, onNpcAttack, playerEntity, onPlayerAttack);
			return;
		}

		const dt = Math.max(0, Math.min(deltaTime, 0.05));
		const myPos = this.getEntity().getPosition();
		const targetPos = playerEntity.getPosition();
		const distance = this.getFlatDistanceTo(playerEntity);

		if (this.isCharging) {
			this.updateCharge(dt, currentTimeSeconds, playerEntity, onPlayerAttack);
			return;
		}

		if (currentTimeSeconds < this.nextChargeAtSeconds && currentTimeSeconds < this.nextMeleeAtSeconds) {
			this.moveToward(targetPos.x - myPos.x, targetPos.z - myPos.z, this.aiConfig.chaseMoveSpeed, dt);
			return;
		}

		if (currentTimeSeconds >= this.nextChargeAtSeconds && distance <= this.chargeRange) {
			this.startCharge(playerEntity, currentTimeSeconds);
			return;
		}

		if (currentTimeSeconds >= this.nextMeleeAtSeconds && distance <= this.meleeRange && this.isTargetInVerticalReach(playerEntity, 0.5)) {
			this.performMelee(playerEntity, currentTimeSeconds, onPlayerAttack);
			return;
		}

		this.moveToward(targetPos.x - myPos.x, targetPos.z - myPos.z, this.aiConfig.chaseMoveSpeed, dt);
	}

	private startCharge(target: Entity, now: number): void {
		this.isCharging = true;
		this.chargeHasHit = false;
		const myPos = this.getEntity().getPosition();
		const targetPos = target.getPosition();
		const dir = new Vec3(targetPos.x - myPos.x, 0, targetPos.z - myPos.z);
		if (dir.lengthSq() <= 0.0001) {
			dir.set(0, 0, 1);
		}
		this.chargeDirection = dir.normalize();
		this.chargeEndTime = now + this.chargeDurationSeconds;
		this.nextChargeAtSeconds = now + this.chargeCooldownSeconds;
		this.spawnRayBeam(target);
	}

	private updateCharge(
		dt: number,
		now: number,
		playerEntity: Entity,
		onPlayerAttack?: (attacker: npc, damage: number) => void,
	): void {
		if (!this.chargeDirection) {
			this.isCharging = false;
			return;
		}

		this.moveToward(this.chargeDirection.x, this.chargeDirection.z, this.chargeSpeed, dt);

		if (!this.chargeHasHit
			&& this.getFlatDistanceTo(playerEntity) <= this.chargeHitRadius
			&& this.isTargetInVerticalReach(playerEntity, 0.5)) {
			this.chargeHasHit = true;
			if (onPlayerAttack) {
				onPlayerAttack(this, this.chargeDamage);
			}
		}

		if (now >= this.chargeEndTime) {
			this.isCharging = false;
			this.chargeDirection = null;
			this.chargeHasHit = false;
		}
	}

	private performMelee(target: Entity, now: number, onPlayerAttack?: (attacker: npc, damage: number) => void): void {
		this.nextMeleeAtSeconds = now + this.meleeCooldownSeconds;
		
		if (this.getFlatDistanceTo(target) <= this.meleeRange && this.isTargetInVerticalReach(target, 0.5)) {
			if (onPlayerAttack) {
				onPlayerAttack(this, this.meleeDamage);
			}
		}
	}

	private spawnRayBeam(target: Entity): void {
		const sceneApp = this.resolveSceneApp(target);
		if (!sceneApp?.root) return;

		const myPos = this.getEntity().getPosition();
		const targetPos = target.getPosition();
		const from = new Vec3(myPos.x, myPos.y + 1.5, myPos.z);
		const to = new Vec3(targetPos.x, myPos.y + 1.5, targetPos.z);
		spawnBeamStrike(sceneApp, from, to, {
			color: [0.3, 0.72, 1.0],
			width: 0.34,
			durationSeconds: 0.42,
		});
		spawnDustRing(sceneApp, new Vec3(myPos.x, myPos.y + 0.2, myPos.z), {
			color: [0.55, 0.85, 1.0],
			scale: 1.5,
			durationSeconds: 0.4,
		});
	}

	private getFlatDistanceTo(target: Entity): number {
		const myPos = this.getEntity().getPosition();
		const targetPos = target.getPosition();
		const dx = targetPos.x - myPos.x;
		const dz = targetPos.z - myPos.z;
		return Math.sqrt(dx * dx + dz * dz);
	}


}