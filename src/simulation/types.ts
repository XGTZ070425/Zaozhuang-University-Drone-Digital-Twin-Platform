export type Vec3 = [number, number, number]
export type Connection = 'Online' | 'Offline'
export type Flight = 'Grounded' | 'Taking Off' | 'Flying' | 'Holding' | 'Returning' | 'Landing'
export type MissionState = 'Idle' | 'Preflight' | 'In Progress' | 'Holding' | 'Returning' | 'Completed' | 'Manual'
export type Result = 'Succeeded' | 'Returned Early' | 'Aborted' | 'Manual'
export type CameraMode = 'RGB' | 'Night' | 'Thermal'
export type Command = 'start' | 'hold' | 'resume' | 'return' | 'abort' | 'land'
export interface PilotInput { forward: number; strafe: number; yaw: number; lift: number }
export interface Waypoint { id: string; position: Vec3; action: string }
export interface Alert { id: string; kind: 'battery' | 'link'; text: string; acknowledged: boolean; at: number }
export interface Sample { time: number; altitude: number | null; speed: number | null; battery: number | null }
export interface Event { id: number; time: number; droneId: string; text: string; level: 'info' | 'warning' | 'success' }
export interface Telemetry {
  position: Vec3; previousPosition: Vec3; heading: number; speed: number; verticalSpeed: number;
  battery: number; voltage: number; current: number; temperature: number; endurance: number;
  flight: Flight; mission: MissionState; result?: Result; intent?: Result;
  elapsed: number; distance: number; remaining: number; progress: number; eta: number; segment: number;
  path: Vec3[]; waypoints: Waypoint[]; pathLength: number;
}
export interface Drone extends Telemetry {
  id: string; name: string; model: string; task: string; home: Vec3; connection: Connection;
  lastSeen: number; signal: number; alerts: Alert[]; history: Sample[]; manual: boolean;
}
export interface Snapshot { time: number; paused: boolean; backgroundPaused: boolean; selectedId: string; drones: Drone[]; events: Event[]; revision: number }
