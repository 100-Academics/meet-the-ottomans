import { AppBase, Entity, Vec3 } from "playcanvas";
import { npc } from "../npc";
import { PLAYER_MOVE_SPEED } from "../../../player/playerMovementConfig";
import { spawnBeamStrike, spawnDustRing } from "../../../util/vfx";

export class PolishHussar extends npc {
	private chargeSpeed = PLAYER_MOVE_SPEED * 2.5;
	private chargeDurationSeconds = 0.6;
	private chargeCooldownSeconds = 3.0;
	private chargeRange = 15;
	private chargeDamage = 12;
	private chargeHitRadius = 2.5;
	
	private meleeDamage = 8;
	private meleeRange = 3.5;
	private meleeCooldownSeconds = 1.5;

	private isCharging = false;
	private chargeDirection: Vec3 | null = null;
	private chargeEndTime = 0;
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
			this.updateCharge(dt, currentTimeSeconds, onPlayerAttack);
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

		if (currentTimeSeconds >= this.nextMeleeAtSeconds && distance <= this.meleeRange) {
			this.performMelee(playerEntity, currentTimeSeconds, onPlayerAttack);
			return;
		}

		this.moveToward(targetPos.x - myPos.x, targetPos.z - myPos.z, this.aiConfig.chaseMoveSpeed, dt);
	}

	private startCharge(target: Entity, now: number): void {
		this.isCharging = true;
		const myPos = this.getEntity().getPosition();
		const targetPos = target.getPosition();
		this.chargeDirection = new Vec3(targetPos.x - myPos.x, 0, targetPos.z - myPos.z).normalize();
		this.chargeEndTime = now + this.chargeDurationSeconds;
		this.nextChargeAtSeconds = now + this.chargeCooldownSeconds;
		this.spawnRayBeam(target);
	}

	private updateCharge(dt: number, now: number, onPlayerAttack?: (attacker: npc, damage: number) => void): void {
		if (!this.chargeDirection) {
			this.isCharging = false;
			return;
		}

		this.moveToward(this.chargeDirection.x, this.chargeDirection.z, this.chargeSpeed, dt);

		const targetPos = (this.getEntity() as any).script?.FirstPersonCamera?.entity;
		if (targetPos && this.getFlatDistanceTo(targetPos) <= this.chargeHitRadius) {
			if (onPlayerAttack) {
				onPlayerAttack(this, this.chargeDamage);
			}
		}

		if (now >= this.chargeEndTime) {
			this.isCharging = false;
			this.chargeDirection = null;
		}
	}

	private performMelee(target: Entity, now: number, onPlayerAttack?: (attacker: npc, damage: number) => void): void {
		this.nextMeleeAtSeconds = now + this.meleeCooldownSeconds;
		
		if (this.getFlatDistanceTo(target) <= this.meleeRange) {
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

	private resolveSceneApp(targetEntity?: Entity): AppBase | undefined {
		const selfEntity = this.getEntity() as any;
		const selfApp = (selfEntity?.app ?? selfEntity?._app) as AppBase | undefined;
		if (selfApp?.root) return selfApp;
		const targetAny = targetEntity as any;
		const targetApp = (targetAny?.app ?? targetAny?._app) as AppBase | undefined;
		if (targetApp?.root) return targetApp;
		const globalApp = (globalThis as any)?.app as AppBase | undefined;
		if (globalApp?.root) return globalApp;
		return undefined;
	}
}